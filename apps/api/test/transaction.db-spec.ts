import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  type ApiError,
  paginatedSchema,
  todayInBangkok,
  type CreateTransactionInput,
  type TransactionInput,
  transactionSchema,
  transactionSummarySchema,
  type TransactionType,
} from '@expense/shared';
import type { Response } from 'supertest';
import { v7 as uuidv7 } from 'uuid';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { PrismaService } from '../src/prisma/prisma.service';
import { type Account, loginAdmin, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { truncateAll } from './support/prisma';
import { freezeDate, unfreezeDate } from './support/clock';
import { createRecords } from './support/records';

let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;
let records: ReturnType<typeof createRecords>;
let snackId: string;

beforeAll(async () => {
  // หน้าประวัติไม่ส่งช่วง = เดือนปัจจุบัน ตรึงวันไว้ให้ test ได้ผลเดิมทุกวัน
  freezeDate('2026-12-21T05:00:00Z');
  app = await createTestApp();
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
  snackId = await categoryId('ขนม');
});

async function categoryId(name: string, type: TransactionType = 'EXPENSE', account = user) {
  const where = { userId: account.userId, name, type, deletedAt: null };
  return (await prisma.category.findFirstOrThrow({ where })).id;
}
async function createChannel(name = 'KBank', account = user) {
  const response = await account.api.post('/payment-channels', { name });
  return (response.body as { id: string }).id;
}

const input = (override: Partial<CreateTransactionInput> = {}): CreateTransactionInput => ({
  id: uuidv7(),
  type: 'EXPENSE',
  amount: '65',
  date: '2026-12-01',
  categoryId: snackId,
  paymentChannelId: null,
  note: null,
  ...override,
});
const send = (override: Partial<CreateTransactionInput> = {}) =>
  user.api.post('/transactions', input(override));
const parse = (response: Response, status = 200) => {
  expect(response.status).toBe(status);
  return transactionSchema.strict().parse(response.body);
};
const create = async (override: Partial<CreateTransactionInput> = {}) =>
  parse(await send(override), 201);

function expectFieldError(response: Response, path: string, message: string) {
  expect(response.status).toBe(400);
  expect(response.body as ApiError).toMatchObject({ message, details: [{ path, message }] });
}

describe('create', () => {
  test('saves a manual transaction whatever source the request asks for', async () => {
    const channelId = await createChannel();
    const body = { ...input({ paymentChannelId: channelId, note: ' ชานม ' }), source: 'RECURRING' };
    const created = parse(await user.api.post('/transactions', body), 201);
    expect(created).toEqual({
      id: created.id,
      type: 'EXPENSE',
      amount: '65.00',
      date: '2026-12-01',
      note: 'ชานม',
      source: 'MANUAL',
      category: { id: snackId, name: 'ขนม', isProtected: false },
      paymentChannel: { id: channelId, name: 'KBank' },
      recurringItemId: null,
      receiptId: null,
    });
    expect(parse(await user.api.get(`/transactions/${created.id}`))).toEqual(created);
  });

  test('keeps every digit of the largest amount and today as the date', async () => {
    const date = todayInBangkok();
    expect(await create({ amount: '9999999.99', date })).toMatchObject({
      amount: '9999999.99',
      date,
    });
  });

  test('a category or channel that is missing, deleted or not yours gets the same answer', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    const deletedCategory = await categoryId('บันเทิง');
    await user.api.delete(`/categories/${deletedCategory}`).expect(204);
    const deletedChannel = await createChannel('SCB');
    await user.api.delete(`/payment-channels/${deletedChannel}`).expect(204);

    for (const id of [randomUUID(), deletedCategory, await categoryId('ขนม', 'EXPENSE', other)]) {
      const response = await send({ categoryId: id });
      expectFieldError(response, 'categoryId', 'ไม่พบหมวดนี้ กรุณาเลือกใหม่');
    }
    for (const id of [randomUUID(), deletedChannel, await createChannel('KBank', other)]) {
      const response = await send({ paymentChannelId: id });
      expectFieldError(response, 'paymentChannelId', 'ไม่พบช่องทางนี้ กรุณาเลือกใหม่');
    }
    expect(await prisma.transaction.count()).toBe(0);
  });

  test('the category must have the same type and cannot be uncategorized', async () => {
    expectFieldError(await send({ type: 'INCOME' }), 'categoryId', 'หมวดไม่ตรงกับประเภทของรายการ');
    expectFieldError(
      await send({ categoryId: await categoryId('ไม่ระบุหมวด') }),
      'categoryId',
      'เลือกหมวดนี้ไม่ได้ กรุณาเลือกหมวดอื่น',
    );
  });

  test('tomorrow is rejected', async () => {
    const date = addDays(todayInBangkok(), 1);
    expect((await send({ date })).status).toBe(400);
  });

  // spec ข้อ 11 "กดบันทึกซ้ำ"
  describe('saving again with the same id', () => {
    test('returns the first transaction and does not overwrite it', async () => {
      const first = await create({ amount: '65' });
      const again = await create({ id: first.id.toUpperCase(), amount: '999', note: 'ใหม่' });
      expect(again).toEqual(first);
      expect(await prisma.transaction.count()).toBe(1);
    });

    test('two requests at the same time make one transaction', async () => {
      const id = uuidv7();
      const [a, b] = await Promise.all([send({ id }), send({ id, amount: '70' })]);
      expect(parse(a, 201)).toEqual(parse(b, 201));
      expect(await prisma.transaction.count()).toBe(1);
    });

    test("another user's id or a deleted one is not found, and shows nothing of it", async () => {
      const other = await signUpUser(app, 'other@mail.com');
      const theirs = uuidv7();
      await other.api
        .post(
          '/transactions',
          input({ id: theirs, categoryId: await categoryId('ขนม', 'EXPENSE', other) }),
        )
        .expect(201);
      const deleted = await create();
      await user.api.delete(`/transactions/${deleted.id}`).expect(204);

      for (const id of [theirs, deleted.id]) {
        const response = await send({ id });
        expect(response.status).toBe(404);
        expect(response.body).toMatchObject({ message: 'ไม่พบรายการนี้' });
        expect(JSON.stringify(response.body)).not.toContain('65');
      }
      expect(await prisma.transaction.count({ where: { userId: user.userId } })).toBe(1);
    });

    test('leaving the id out lets the api make one, with no check for a repeat', async () => {
      const body = { ...input(), id: undefined };
      const [a, b] = [
        parse(await user.api.post('/transactions', body), 201),
        parse(await user.api.post('/transactions', body), 201),
      ];
      expect(a.id).not.toBe(b.id);
      expect(await prisma.transaction.count()).toBe(2);
    });

    test.each([
      ['not a UUID', 'abc'],
      ['a UUID v4', randomUUID()],
    ])('an id that is %s is rejected', async (_, id) => {
      const response = await send({ id });
      expect(response.status).toBe(400);
      expect((response.body as ApiError).details).toEqual([
        { path: 'id', message: 'รหัสรายการไม่ถูกต้อง' },
      ]);
    });
  });
});

describe('update', () => {
  const update = (id: string, override: Partial<TransactionInput>) =>
    user.api.put(`/transactions/${id}`, input(override));

  test('changes every field, including the type with a matching category', async () => {
    const { id } = await create({ note: 'เดิม', paymentChannelId: await createChannel() });
    const changes = {
      type: 'INCOME' as const,
      amount: '100.5',
      date: '2026-11-30',
      categoryId: await categoryId('โบนัส', 'INCOME'),
    };
    expect(parse(await update(id, changes))).toMatchObject({
      type: 'INCOME',
      amount: '100.50',
      date: '2026-11-30',
      note: null,
      category: { name: 'โบนัส' },
      paymentChannel: null,
    });
  });

  test('a new type needs a new category', async () => {
    const { id } = await create();
    const response = await update(id, { type: 'INCOME' });
    expectFieldError(response, 'categoryId', 'หมวดไม่ตรงกับประเภทของรายการ');
  });

  test('uncategorized can be kept but not chosen', async () => {
    const uncategorized = await categoryId('ไม่ระบุหมวด');
    const moved = await create();
    await user.api.delete(`/categories/${snackId}`).expect(204);
    const kept = await update(moved.id, { amount: '54', categoryId: uncategorized });
    expect(parse(kept)).toMatchObject({ amount: '54.00', category: { isProtected: true } });

    const other = await create({ categoryId: await categoryId('มื้อหลัก') });
    expectFieldError(
      await update(other.id, { categoryId: uncategorized }),
      'categoryId',
      'เลือกหมวดนี้ไม่ได้ กรุณาเลือกหมวดอื่น',
    );
  });

  test('a transaction from a recurring item keeps its type and source', async () => {
    const { id } = await records.transaction(snackId, { source: 'RECURRING' });
    expect(parse(await update(id, { amount: '459' }))).toMatchObject({
      amount: '459.00',
      source: 'RECURRING',
    });
    expectFieldError(
      await update(id, { type: 'INCOME', categoryId: await categoryId('โบนัส', 'INCOME') }),
      'type',
      'รายการจากรายการประจำเปลี่ยนประเภทไม่ได้',
    );
  });
});

describe('delete', () => {
  test('also deletes the receipt and marks the recurring round as skipped', async () => {
    const { id } = await records.transaction(snackId, { source: 'RECURRING' });
    const receipt = await records.receipt({ transactionId: id, status: 'CONFIRMED' });
    const item = await records.recurringItem(snackId);
    const round = await prisma.recurringOccurrence.create({
      data: {
        recurringItemId: item.id,
        dueDate: new Date('2026-12-15'),
        status: 'PAID',
        transactionId: id,
      },
    });

    await user.api.delete(`/transactions/${id}`).expect(204);

    expect((await user.api.get(`/transactions/${id}`)).status).toBe(404);
    expect((await user.api.delete(`/transactions/${id}`)).status).toBe(404);
    const row = await prisma.transaction.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).not.toBeNull();
    const savedReceipt = await prisma.receipt.findUniqueOrThrow({ where: { id: receipt.id } });
    expect(savedReceipt.deletedAt).not.toBeNull();
    expect(
      await prisma.recurringOccurrence.findUniqueOrThrow({ where: { id: round.id } }),
    ).toMatchObject({ status: 'SKIPPED', transactionId: id, deletedAt: null });
  });

  // ไม่ล็อกก่อนตรวจหมวด รายการจะไปค้างอยู่ในหมวดที่เพิ่งถูกลบ
  test('saving into a category while it is being deleted never leaves an orphan', async () => {
    const names = ['ที่พัก', 'มื้อหลัก', 'ขนม', 'เครื่องดื่ม', 'เดินทาง', 'ช้อปปิ้ง', 'ของใช้'];
    for (const name of names) {
      const id = await categoryId(name);
      const { id: existing } = await create({ categoryId: id });
      await Promise.all([
        user.api.delete(`/categories/${id}`),
        send({ categoryId: id }),
        user.api.put(`/transactions/${existing}`, input({ categoryId: id })),
        send({ categoryId: id }),
      ]);
      const orphans = await prisma.transaction.count({
        where: { deletedAt: null, category: { deletedAt: { not: null } } },
      });
      expect({ name, orphans }).toEqual({ name, orphans: 0 });
    }
  });
});

describe('list', () => {
  const list = async (query = '') => {
    const response = await user.api.get(`/transactions${query}`);
    expect(response.status).toBe(200);
    return paginatedSchema(transactionSchema.strict()).parse(response.body);
  };
  const notes = async (query = '') => (await list(query)).data.map((item) => item.note);

  test('newest day first, and the last saved first within a day', async () => {
    await create({ date: '2026-12-02', note: 'a' });
    await create({ date: '2026-12-03', note: 'b' });
    await create({ date: '2026-12-02', note: 'c' });
    await create({ date: '2026-11-30', note: 'd' });
    expect(await notes('?from=2026-11-01')).toEqual(['b', 'c', 'a', 'd']);
  });

  test('pages of 20 with the total of every page', async () => {
    expect(await list()).toEqual({ data: [], total: 0, totalPages: 0 });
    for (let i = 1; i <= 25; i += 1) await records.transaction(snackId, { note: String(i) });
    const [first, second, beyond] = [await list(), await list('?page=2'), await list('?page=9')];
    expect(first).toMatchObject({ total: 25, totalPages: 2 });
    expect([first.data.length, second.data.length]).toEqual([20, 5]);
    expect(new Set([...first.data, ...second.data].map((item) => item.id)).size).toBe(25);
    expect(beyond).toEqual({ data: [], total: 25, totalPages: 2 });
    expect(await list('?limit=10')).toMatchObject({ totalPages: 3 });
  });

  test('leaves out deleted transactions and those of someone else', async () => {
    const { id } = await create({ note: 'ลบ' });
    await user.api.delete(`/transactions/${id}`).expect(204);
    const other = await signUpUser(app, 'other@mail.com');
    const otherCategory = await categoryId('ขนม', 'EXPENSE', other);
    const theirs = await createRecords(prisma, other.userId).transaction(otherCategory);
    expect(await list()).toMatchObject({ data: [], total: 0 });

    for (const response of [
      await user.api.get(`/transactions/${theirs.id}`),
      await user.api.put(`/transactions/${theirs.id}`, input()),
      await user.api.delete(`/transactions/${theirs.id}`),
    ]) {
      expect(response.status).toBe(404);
      expect((response.body as ApiError).message).toBe('ไม่พบรายการนี้');
    }
  });

  test('from and to are optional and include both ends', async () => {
    for (const day of ['09', '10', '11']) await create({ date: `2026-12-${day}`, note: day });
    expect(await notes('?from=2026-12-10')).toEqual(['11', '10']);
    expect(await notes('?to=2026-12-10')).toEqual(['10', '09']);
    expect(await notes('?from=2026-12-10&to=2026-12-10')).toEqual(['10']);
    expect(await list('?from=2026-12-10')).toMatchObject({ total: 2 });
  });

  test('no range means this month in Thailand, to alone looks back 365 days', async () => {
    await create({ date: '2026-11-30', note: 'nov' });
    await create({ date: '2026-12-01', note: 'dec' });
    await create({ date: '2025-12-08', note: 'last year' });
    expect(await notes()).toEqual(['dec']);
    expect(await notes('?to=2026-12-09')).toEqual(['dec', 'nov']); // 9 Dec 2025 – 9 Dec 2026
    expect(await notes('?to=2026-12-08')).toEqual(['dec', 'nov', 'last year']);
  });

  test('a range of 366 days is fine, 367 is not', async () => {
    expect((await user.api.get('/transactions?from=2026-01-01&to=2027-01-01')).status).toBe(200);
    const tooWide = await user.api.get('/transactions?from=2026-01-01&to=2027-01-02');
    expect(tooWide.status).toBe(400);
    expect((tooWide.body as ApiError).details).toEqual([
      { path: 'to', message: 'ช่วงวันที่กว้างได้ไม่เกิน 366 วัน' },
    ]);
  });

  test.each([
    '?page=abc',
    '?page=0',
    '?page=999999999999',
    '?limit=101',
    '?from=2026-12-11&to=2026-12-10',
    '?from=2026-02-30',
    '?from=2025-01-01',
    '?type=BOTH',
    '?categoryIds=abc',
    '?categoryIds=1;DROP TABLE',
    '?channelId=abc',
    // ส่งซ้ำ Express แปลงเป็น array / ส่งแบบ object ต้องไม่หลุดเป็นตัวกรองของ Prisma
    `?categoryIds=${randomUUID()}&categoryIds=${randomUUID()}`,
    `?q=${'x'.repeat(101)}`,
    '/abc',
  ])('%s is a bad request, not a crash', async (suffix) => {
    expect((await user.api.get(`/transactions${suffix}`)).status).toBe(400);
  });

  test('bracket keys are not Prisma filters, they are ignored like any unknown field', async () => {
    await create({ note: 'มี' });
    // Express 5 อ่าน type[in] เป็นชื่อ key ตรงๆ แล้ว z.object() ตัดทิ้ง
    for (const query of ['?type[in]=INCOME', '?channelId[not]=x', '?userId=x']) {
      expect(await notes(query)).toEqual(['มี']);
    }
  });
});

describe('filters and totals', () => {
  type CategoryKey = 'snack' | 'meal' | 'salary' | 'none';
  type Row = { note: string; type?: TransactionType; amount?: string; category?: CategoryKey };
  const summaryOf = async (query = '') => {
    const response = await user.api.get(`/transactions/summary${query}`);
    expect(response.status).toBe(200);
    return transactionSummarySchema.strict().parse(response.body);
  };
  const notesOf = async (query: string) => {
    const response = await user.api.get(`/transactions${query}`);
    expect(response.status).toBe(200);
    return paginatedSchema(transactionSchema)
      .parse(response.body)
      .data.map((item) => item.note);
  };

  let kbank: string;
  let ids: Record<CategoryKey, string>;
  beforeEach(async () => {
    kbank = await createChannel('KBank');
    ids = {
      snack: snackId,
      meal: await categoryId('มื้อหลัก'),
      salary: await categoryId('เงินเดือน', 'INCOME'),
      none: await categoryId('ไม่ระบุหมวด'),
    };
    // คนละวัน ลำดับในผลลัพธ์จึงชัด (ใหม่ไปเก่า)
    const rows: (Row & { channel?: boolean; date: string })[] = [
      { note: 'Coffee เย็น', category: 'snack', amount: '60', channel: true, date: '2026-12-10' },
      { note: 'กาแฟร้อน', category: 'snack', amount: '45.50', date: '2026-12-11' },
      { note: 'ข้าวมันไก่', category: 'meal', amount: '65', channel: true, date: '2026-12-12' },
      { note: 'เงินเดือน', category: 'salary', type: 'INCOME', amount: '25000', date: '2026-12-13' },
      { note: 'ลด 100%_off', category: 'none', amount: '10', date: '2026-12-14' },
    ];
    for (const row of rows) {
      if (row.category === 'none') {
        // "ไม่ระบุหมวด" เลือกผ่าน api ไม่ได้ มีได้จากการลบหมวดเท่านั้น
        await records.transaction(ids.none, {
          note: row.note,
          amount: row.amount,
          date: new Date(row.date),
        });
        continue;
      }
      await create({
        note: row.note,
        type: row.type ?? 'EXPENSE',
        amount: row.amount ?? '1',
        categoryId: ids[row.category ?? 'snack'],
        paymentChannelId: row.channel ? kbank : null,
        date: row.date,
      });
    }
  });

  test('several filters at once', async () => {
    const both = `${ids.snack},${ids.none}`;
    expect(await notesOf(`?type=EXPENSE&categoryIds=${both}&channelId=none`)).toEqual([
      'ลด 100%_off',
      'กาแฟร้อน',
    ]);
    expect(await notesOf(`?categoryIds=${ids.snack}&channelId=${kbank}&q=COFFEE`)).toEqual([
      'Coffee เย็น',
    ]);
    expect(await notesOf('?type=INCOME')).toEqual(['เงินเดือน']);
  });

  test('the search is case-insensitive and % or _ are plain characters', async () => {
    expect(await notesOf('?q=coffee')).toEqual(['Coffee เย็น']);
    expect(await notesOf(`?q=${encodeURIComponent('%')}`)).toEqual(['ลด 100%_off']);
    expect(await notesOf('?q=_')).toEqual(['ลด 100%_off']);
    expect(await notesOf(`?q=${encodeURIComponent('\\')}`)).toEqual([]);
    expect(await notesOf('?q=กาแฟ')).toEqual(['กาแฟร้อน']);
  });

  test('totals count every page and follow the filters', async () => {
    expect(await summaryOf()).toEqual({ income: '25000.00', expense: '180.50', net: '24819.50' });
    expect(await summaryOf(`?categoryIds=${ids.snack}`)).toEqual({
      income: '0.00',
      expense: '105.50',
      net: '-105.50',
    });
    const onePage = await user.api.get('/transactions?limit=1');
    expect(onePage.body).toMatchObject({ total: 5 });
    expect(await summaryOf('?from=2026-11-01&to=2026-11-30')).toEqual({
      income: '0.00',
      expense: '0.00',
      net: '0.00',
    });
  });

  test('totals leave out deleted rows and rows of someone else', async () => {
    const extra = await create({ amount: '1000', note: 'ลบ' });
    await user.api.delete(`/transactions/${extra.id}`).expect(204);
    const other = await signUpUser(app, 'other@mail.com');
    const theirSnack = await categoryId('ขนม', 'EXPENSE', other);
    await createRecords(prisma, other.userId).transaction(theirSnack, {
      amount: '999',
      date: new Date('2026-12-10'),
    });
    expect(await summaryOf()).toMatchObject({ expense: '180.50' });
    // หมวดของคนอื่นไม่ error แต่ไม่ตรงกับอะไร
    expect(await notesOf(`?categoryIds=${theirSnack}`)).toEqual([]);
    expect(await summaryOf(`?categoryIds=${theirSnack}`)).toMatchObject({ expense: '0.00' });
  });

  test('a link with more than 50 categories still works', async () => {
    const created: string[] = [];
    for (let i = 0; i < 60; i += 1) {
      const response = await user.api.post('/categories', {
        name: `หมวด ${i}`,
        type: 'EXPENSE',
        costType: 'FLEXIBLE',
      });
      created.push((response.body as { id: string }).id);
    }
    await create({ categoryId: created[59], note: 'หมวดที่ 60', amount: '5' });
    const query = `?categoryIds=${created.join(',')}`;
    expect(await notesOf(query)).toEqual(['หมวดที่ 60']);
    expect(await summaryOf(query)).toMatchObject({ expense: '5.00' });
  });

  test.each(['?categoryIds=abc', '?channelId=abc', '?from=2026-01-01&to=2027-01-02', '?type=x'])(
    'summary%s is a bad request',
    async (query) => {
      expect((await user.api.get(`/transactions/summary${query}`)).status).toBe(400);
    },
  );
});

test('an admin cannot use transactions', async () => {
  const admin = await loginAdmin(app);
  expect((await admin.api.get('/transactions')).status).toBe(403);
  expect((await admin.api.post('/transactions', input())).status).toBe(403);
});
