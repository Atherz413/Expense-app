import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type ApiError,
  paginatedSchema,
  receiptDetailSchema,
  receiptImageUrlSchema,
  receiptSchema,
  transactionSchema,
} from '@expense/shared';
import request, { type Response } from 'supertest';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { lockUser } from '../src/prisma/lock-user';
import { PrismaService } from '../src/prisma/prisma.service';
import { SlipReader } from '../src/receipt/slip-reader';
import { type Account, loginAdmin, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { FakeReceiptStorage } from './support/fake-receipt-storage';
import { untilSomeoneWaits } from './support/locks';
import { truncateAll } from './support/prisma';
import { createRecords } from './support/records';

const storage = new FakeReceiptStorage();
let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;
let other: Account;
let records: ReturnType<typeof createRecords>;

beforeAll(async () => {
  app = await createTestApp([], storage);
  prisma = app.get(PrismaService);
});
afterAll(() => app.close());
beforeEach(async () => {
  storage.reset();
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
  other = await signUpUser(app, 'other@mail.com');
  records = createRecords(prisma, user.userId);
});
afterEach(async () => {
  jest.restoreAllMocks();
  // งานอ่านเบื้องหลังที่ค้างอยู่ชนกับการล้างตารางของ test ถัดไป
  await app.get(SlipReader).idle();
});

const NOT_FOUND = 'ไม่พบสลิปนี้';
function expectError(response: Response, status: number, message: string) {
  expect(response.body as ApiError).toMatchObject({ statusCode: status, message });
  expect(response.status).toBe(status);
}
const parse = (response: Response) => {
  expect(response.status).toBe(200);
  return receiptDetailSchema.strict().parse(response.body);
};
const list = async (query = '') => {
  const response = await user.api.get(`/receipts${query}`);
  expect(response.status).toBe(200);
  return paginatedSchema(receiptSchema.strict()).parse(response.body);
};

/** สลิปที่ยืนยันแล้ว: AI อ่านได้ 100.00 ผู้ใช้แก้เป็น 120.50 */
async function confirmedReceipt() {
  const { id: categoryId } = await prisma.category.findFirstOrThrow({
    where: { userId: user.userId, name: 'ขนม' },
  });
  const transaction = await records.transaction(categoryId, { amount: '120.5', source: 'RECEIPT' });
  const receipt = await records.receipt({
    status: 'CONFIRMED',
    aiAmount: '100',
    transactionId: transaction.id,
  });
  return { receipt, transaction };
}

describe('list', () => {
  test('is newest first, paginated, without deleted slips or those of others', async () => {
    const at = (day: number) => new Date(`2026-12-0${day}T05:00:00Z`);
    const old = await records.receipt({ createdAt: at(1), status: 'UPLOADED' });
    const recent = await records.receipt({ createdAt: at(3), status: 'FAILED' });
    const middle = await records.receipt({ createdAt: at(2), aiAmount: '65' });
    await records.receipt({ createdAt: at(4), deletedAt: new Date() });
    await createRecords(prisma, other.userId).receipt({ createdAt: at(5) });

    const first = await list('?limit=2');
    expect(first).toMatchObject({ total: 3, totalPages: 2 });
    expect(first.data.map((row) => row.id)).toEqual([recent.id, middle.id]);
    expect(first.data[1]).toEqual({
      id: middle.id,
      status: 'EXTRACTED',
      amount: '65.00',
      createdAt: '2026-12-02T05:00:00.000Z',
      transactionId: null,
    });
    expect((await list('?limit=2&page=2')).data.map((row) => row.id)).toEqual([old.id]);
  });

  test('is empty at first and refuses a bad page', async () => {
    expect(await list()).toEqual({ data: [], total: 0, totalPages: 0 });
    expect((await user.api.get('/receipts?page=0')).status).toBe(400);
  });

  test('a confirmed slip shows the amount the user saved', async () => {
    const { receipt, transaction } = await confirmedReceipt();
    expect((await list()).data).toEqual([
      expect.objectContaining({ id: receipt.id, amount: '120.50', transactionId: transaction.id }),
    ]);
  });
});

test('one slip is returned without its file location', async () => {
  const receipt = await records.receipt({ status: 'UPLOADED' });
  const response = await user.api.get(`/receipts/${receipt.id}`);
  expect(parse(response)).toMatchObject({ id: receipt.id, status: 'UPLOADED', amount: null });
  expect(response.text).not.toContain('receipts/test.jpg');
});

test('no answer about slips is kept in the browser cache, errors included', async () => {
  const { id } = await records.receipt({ status: 'FAILED', retryCount: 3 });
  const missing = '0193d7a0-0000-7000-8000-000000000001';
  const answers = [
    [200, await user.api.get('/receipts')],
    [200, await user.api.get(`/receipts/${id}`)],
    [200, await user.api.get(`/receipts/${id}/image-url`)],
    [400, await user.api.post('/receipts')],
    [400, await user.api.post(`/receipts/${id}/retry`)],
    [400, await user.api.post(`/receipts/${id}/confirm`, {})],
    [204, await user.api.delete(`/receipts/${id}`)],
    [404, await user.api.get(`/receipts/${missing}`)],
    [401, await request(app.getHttpServer()).get('/receipts')],
  ] as const;
  for (const [status, response] of answers) {
    expect(response.status).toBe(status);
    expect(response.headers['cache-control']).toBe('no-store');
  }
});

describe('image link', () => {
  test('is signed for the owner, never cached and never logged', async () => {
    const logged = (['log', 'warn', 'error'] as const).map((level) =>
      jest.spyOn(Logger.prototype, level).mockImplementation(),
    );
    const receipt = await records.receipt({ imageKey: 'receipts/a/b.jpg' });
    const response = await user.api.get(`/receipts/${receipt.id}/image-url`);
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    const { url } = receiptImageUrlSchema.strict().parse(response.body);
    expect(url).toContain('receipts/a/b.jpg');
    expect(storage.signedKeys).toEqual(['receipts/a/b.jpg']);
    expect(JSON.stringify(logged.map((spy) => spy.mock.calls))).not.toContain('X-Amz');
  });

  test('is 503 when R2 is not set up', async () => {
    storage.state = 'unconfigured';
    const { id } = await records.receipt();
    expect((await user.api.get(`/receipts/${id}/image-url`)).status).toBe(503);
  });
});

describe('delete', () => {
  test('hides the slip but keeps the row and the file', async () => {
    const receipt = await records.receipt();
    expect((await user.api.delete(`/receipts/${receipt.id}`)).status).toBe(204);
    expect((await list()).total).toBe(0);
    expectError(await user.api.get(`/receipts/${receipt.id}/image-url`), 404, NOT_FOUND);
    expectError(await user.api.delete(`/receipts/${receipt.id}`), 404, NOT_FOUND);
    expect(await prisma.receipt.findUniqueOrThrow({ where: { id: receipt.id } })).toMatchObject({
      deletedAt: expect.any(Date) as Date,
      imageKey: receipt.imageKey,
    });
    expect(storage.signedKeys).toEqual([]);
  });

  const CONFIRMED = 'สลิปนี้ยืนยันแล้ว ลบได้จากรายการที่ผูกอยู่';

  test('is 409 for a confirmed slip', async () => {
    const { receipt } = await confirmedReceipt();
    expectError(await user.api.delete(`/receipts/${receipt.id}`), 409, CONFIRMED);
    expect((await list()).total).toBe(1);
  });

  test('sees a confirmation that finished while it waited', async () => {
    const receipt = await records.receipt();
    let response: Promise<Response> | undefined;
    await prisma.$transaction(async (tx) => {
      await lockUser(tx, user.userId);
      response = user.api.delete(`/receipts/${receipt.id}`).then((result) => result);
      await untilSomeoneWaits(prisma);
      await tx.receipt.update({ where: { id: receipt.id }, data: { status: 'CONFIRMED' } });
    });
    expectError((await response)!, 409, CONFIRMED);
    expect((await list()).total).toBe(1);
  });
});

describe('access', () => {
  const requests = (id: string) =>
    [
      ['get', `/receipts/${id}`],
      ['get', `/receipts/${id}/image-url`],
      ['delete', `/receipts/${id}`],
    ] as const;

  test('slips of others look like they do not exist', async () => {
    const theirs = await createRecords(prisma, other.userId).receipt();
    for (const [method, path] of requests(theirs.id)) {
      expectError(await user.api[method](path), 404, NOT_FOUND);
    }
    expect(storage.signedKeys).toEqual([]);
    const row = await prisma.receipt.findUniqueOrThrow({ where: { id: theirs.id } });
    expect(row.deletedAt).toBeNull();
  });

  test('ADMIN is 403 and a bad id is 400', async () => {
    const admin = await loginAdmin(app);
    const { id } = await records.receipt();
    for (const [method, path] of [...requests(id), ['get', '/receipts'] as const]) {
      expect((await admin.api[method](path)).status).toBe(403);
    }
    for (const [method, path] of requests('abc')) {
      expect((await user.api[method](path)).status).toBe(400);
    }
  });
});

describe('the transaction of a slip', () => {
  const receiptIdOf = async (transactionId: string) => {
    const response = await user.api.get(`/transactions/${transactionId}`);
    return transactionSchema.strict().parse(response.body).receiptId;
  };

  test('links back to the slip', async () => {
    const { receipt, transaction } = await confirmedReceipt();
    expect(await receiptIdOf(transaction.id)).toBe(receipt.id);
  });

  test('has no link when there is no slip to open', async () => {
    const { receipt, transaction } = await confirmedReceipt();
    await prisma.receipt.update({ where: { id: receipt.id }, data: { deletedAt: new Date() } });
    expect(await receiptIdOf(transaction.id)).toBeNull();
  });
});
