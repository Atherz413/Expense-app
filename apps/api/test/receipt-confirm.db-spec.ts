import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type ApiError,
  confirmReceiptResultSchema,
  receiptDetailSchema,
  transactionSchema,
} from '@expense/shared';
import type { Response } from 'supertest';
import { seedDefaultCategories } from '../prisma/seed/seed';
import type { Prisma } from '../src/generated/prisma/client';
import { lockUser } from '../src/prisma/lock-user';
import { PrismaService } from '../src/prisma/prisma.service';
import { SlipReader } from '../src/receipt/slip-reader';
import { type Account, loginAdmin, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { freezeDate, unfreezeDate } from './support/clock';
import { FakeReceiptStorage } from './support/fake-receipt-storage';
import { FakeSlipAi } from './support/fake-slip-ai';
import { untilSomeoneWaits } from './support/locks';
import { truncateAll } from './support/prisma';
import { createRecords } from './support/records';

let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;
let records: ReturnType<typeof createRecords>;
let food: string;

beforeAll(async () => {
  freezeDate('2026-12-27T05:00:00Z');
  app = await createTestApp([], new FakeReceiptStorage(), new FakeSlipAi());
  prisma = app.get(PrismaService);
});
afterAll(async () => {
  await app.close();
  unfreezeDate();
});
beforeEach(async () => {
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
  records = createRecords(prisma, user.userId);
  food = await categoryId({ type: 'EXPENSE', isProtected: false });
});
afterEach(() => app.get(SlipReader).idle());

async function categoryId(where: Prisma.CategoryWhereInput) {
  const row = await prisma.category.findFirstOrThrow({ where: { userId: user.userId, ...where } });
  return row.id;
}
/** ค่าที่ผู้ใช้แก้ในฟอร์มแล้ว ต่างจากที่ AI อ่าน */
const form = (change: object = {}) => ({
  type: 'EXPENSE',
  amount: '120.50',
  date: '2026-12-02',
  categoryId: food,
  paymentChannelId: null,
  note: 'ร้านทดสอบ',
  ...change,
});
const confirm = (id: string, body: object = form(), as: Account = user) =>
  as.api.post(`/receipts/${id}/confirm`, body);
const confirmed = (response: Response) => {
  expect(response.status).toBe(201);
  return confirmReceiptResultSchema.strict().parse(response.body);
};
function expectError(response: Response, status: number, message: string) {
  expect(response.body as ApiError).toMatchObject({ statusCode: status, message });
  expect(response.status).toBe(status);
}
const row = (id: string) => prisma.receipt.findUniqueOrThrow({ where: { id } });
const extracted = (data: Partial<Prisma.ReceiptUncheckedCreateInput> = {}) =>
  records.receipt({
    aiAmount: '100',
    aiDate: new Date('2026-12-01'),
    aiMerchant: 'ร้านทดสอบ',
    aiCategoryId: food,
    ...data,
  });

describe('confirm', () => {
  test('makes one RECEIPT transaction and links it', async () => {
    const { id } = await extracted();
    const { transaction, remaining, nextReceiptId } = confirmed(await confirm(id));
    expect(transaction).toMatchObject({
      type: 'EXPENSE',
      amount: '120.50',
      date: '2026-12-02',
      note: 'ร้านทดสอบ',
      source: 'RECEIPT',
      category: { id: food },
      paymentChannel: null,
      receiptId: id,
    });
    expect({ remaining, nextReceiptId }).toEqual({ remaining: 0, nextReceiptId: null });

    const saved = await row(id);
    expect(saved).toMatchObject({ status: 'CONFIRMED', transactionId: transaction.id });
    // ค่าที่ AI อ่านยังอยู่ ใช้คิด % อ่านสำเร็จใน Admin
    expect(saved.aiAmount?.toFixed(2)).toBe('100.00');
    const detail = await user.api.get(`/transactions/${transaction.id}`);
    expect(transactionSchema.parse(detail.body)).toEqual(transaction);
    expect(await prisma.transaction.count()).toBe(1);
  });

  test('FAILED can be confirmed by hand', async () => {
    const { id } = await records.receipt({ status: 'FAILED', retryCount: 3 });
    confirmed(await confirm(id));
    expect(await row(id)).toMatchObject({ status: 'CONFIRMED', aiAmount: null });
  });

  test('INCOME with an income category and a channel works', async () => {
    const { id } = await extracted();
    const income = await categoryId({ type: 'INCOME', isProtected: false });
    const channel = await prisma.paymentChannel.create({
      data: { userId: user.userId, name: 'ธนาคาร' },
    });
    const { transaction } = confirmed(
      await confirm(
        id,
        form({ type: 'INCOME', categoryId: income, paymentChannelId: channel.id, note: null }),
      ),
    );
    expect(transaction).toMatchObject({
      type: 'INCOME',
      category: { id: income },
      paymentChannel: { id: channel.id },
      note: null,
    });
  });

  test('two confirms at once give the same transaction', async () => {
    const { id } = await extracted();
    const responses = await Promise.all([confirm(id), confirm(id)]);
    const [first, second] = responses.map(confirmed);
    expect(second?.transaction).toEqual(first?.transaction);
    expect(await prisma.transaction.count()).toBe(1);
  });

  test('a second confirm with other values changes nothing', async () => {
    const { id } = await extracted();
    const first = confirmed(await confirm(id));
    const again = confirmed(await confirm(id, form({ amount: '999.00', note: 'อื่น' })));
    expect(again).toEqual(first);
    expect(await prisma.transaction.count()).toBe(1);
  });

  test.each(['UPLOADED', 'PROCESSING'] as const)('%s is 409', async (status) => {
    const { id } = await records.receipt({ status });
    expectError(await confirm(id), 409, 'กำลังอ่านสลิปอยู่ รอสักครู่');
    expect(await prisma.transaction.count()).toBe(0);
  });

  test.each([
    ['a protected category', async () => ({ categoryId: await categoryId({ isProtected: true }) })],
    ['a category of the other type', () => ({ type: 'INCOME' })],
    ['a date after today', () => ({ date: '2026-12-28' })],
    ['no amount', () => ({ amount: '' })],
    ['a channel that does not exist', () => ({ paymentChannelId: food })],
  ])('%s is 400 and the slip stays', async (_name, change) => {
    const { id } = await extracted();
    expect((await confirm(id, form(await change()))).status).toBe(400);
    expect(await row(id)).toMatchObject({ status: 'EXTRACTED', transactionId: null });
    expect(await prisma.transaction.count()).toBe(0);
  });

  test('ADMIN is 403, slips of others and deleted ones are 404', async () => {
    const { id } = await extracted();
    expect((await confirm(id, form(), await loginAdmin(app))).status).toBe(403);
    const other = await signUpUser(app, 'b@mail.com');
    expectError(await confirm(id, form(), other), 404, 'ไม่พบสลิปนี้');
    await user.api.delete(`/receipts/${id}`);
    expectError(await confirm(id), 404, 'ไม่พบสลิปนี้');
    expect(await prisma.transaction.count()).toBe(0);
  });
});

describe('confirm against delete: exactly one wins', () => {
  /** ถือ lock ของผู้ใช้ไว้จนทั้งสองคำขอมารอตามลำดับที่กำหนด */
  async function inOrder(first: () => PromiseLike<Response>, second: () => PromiseLike<Response>) {
    let responses: Promise<Response>[] = [];
    await prisma.$transaction(async (tx) => {
      await lockUser(tx, user.userId);
      responses = [Promise.resolve(first())];
      await untilSomeoneWaits(prisma, 1);
      responses.push(Promise.resolve(second()));
      await untilSomeoneWaits(prisma, 2);
    });
    return (await Promise.all(responses)).map((response) => response.status);
  }

  test('confirm first', async () => {
    const { id } = await extracted();
    const remove = () => user.api.delete(`/receipts/${id}`);
    expect(await inOrder(() => confirm(id), remove)).toEqual([201, 409]);
    expect(await row(id)).toMatchObject({ status: 'CONFIRMED', deletedAt: null });
  });

  test('delete first', async () => {
    const { id } = await extracted();
    const remove = () => user.api.delete(`/receipts/${id}`);
    expect(await inOrder(remove, () => confirm(id))).toEqual([204, 404]);
    expect(await prisma.transaction.count()).toBe(0);
  });
});

test('next is the newest slip left, deleted and confirmed ones are skipped', async () => {
  const at = (minute: number) => ({ createdAt: new Date(Date.UTC(2026, 11, 26, 5, minute)) });
  const { id } = await extracted(at(5));
  await extracted(at(1));
  const next = await records.receipt({ status: 'FAILED', ...at(2) });
  await extracted({ ...at(3), deletedAt: new Date() });
  await records.receipt({ status: 'UPLOADED', ...at(4) });
  await records.receipt({ status: 'CONFIRMED', ...at(6) });
  const other = await signUpUser(app, 'b@mail.com');
  await createRecords(prisma, other.userId).receipt(at(7));
  expect(confirmed(await confirm(id))).toMatchObject({ remaining: 2, nextReceiptId: next.id });
});

describe('detail', () => {
  const detail = async (id: string) => {
    const response = await user.api.get(`/receipts/${id}`);
    expect(response.status).toBe(200);
    return receiptDetailSchema.strict().parse(response.body);
  };

  test('has what the AI read and the tries left', async () => {
    const { id } = await extracted({ retryCount: 1 });
    expect(await detail(id)).toMatchObject({
      status: 'EXTRACTED',
      amount: '100.00',
      aiDate: '2026-12-01',
      aiMerchant: 'ร้านทดสอบ',
      aiCategoryId: food,
      retriesLeft: 2,
    });
    const failed = await records.receipt({ status: 'FAILED', retryCount: 3 });
    expect(await detail(failed.id)).toMatchObject({
      aiDate: null,
      aiMerchant: null,
      aiCategoryId: null,
      retriesLeft: 0,
    });
  });

  test('aiCategoryId is hidden when the category is deleted, protected or INCOME', async () => {
    const deleted = await prisma.category.findFirstOrThrow({
      where: { userId: user.userId, type: 'EXPENSE', isProtected: false, id: { not: food } },
    });
    const ids = [
      deleted.id,
      await categoryId({ type: 'EXPENSE', isProtected: true }),
      await categoryId({ type: 'INCOME', isProtected: false }),
    ];
    await prisma.category.update({ where: { id: deleted.id }, data: { deletedAt: new Date() } });
    for (const aiCategoryId of ids) {
      const { id } = await extracted({ aiCategoryId });
      expect((await detail(id)).aiCategoryId).toBeNull();
    }
  });
});
