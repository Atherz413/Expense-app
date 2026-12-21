import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  categoryBreakdownSchema,
  homeBadgesSchema,
  monthSummarySchema,
  pendingReceiptsSchema,
  recurringOverviewSchema,
  type TransactionType,
} from '@expense/shared';
import type { z } from 'zod';
import { seedDefaultCategories } from '../prisma/seed/seed';
import type { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { type Account, loginAdmin, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { freezeDate, unfreezeDate } from './support/clock';
import { truncateAll } from './support/prisma';
import { createRecords } from './support/records';

let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;
let records: ReturnType<typeof createRecords>;

beforeAll(async () => {
  // 00:30 ของ 1 Dec 2026 เวลาไทย ซึ่ง UTC ยังเป็น 30 Nov — "เดือนนี้" ต้องเป็น Dec
  freezeDate('2026-11-30T17:30:00Z');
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
});

async function categoryId(name: string, type: TransactionType = 'EXPENSE', account = user) {
  const where = { userId: account.userId, name, type, deletedAt: null };
  return (await prisma.category.findFirstOrThrow({ where })).id;
}

async function get<Schema extends z.ZodType>(path: string, schema: Schema, account = user) {
  const response = await account.api.get(path);
  expect(response.status).toBe(200);
  return schema.parse(response.body);
}

/** รายการลง DB ตรงๆ วันที่เป็น "YYYY-MM-DD" */
const spend = (category: string, amount: string, date = '2026-12-05', extra = {}) =>
  records.transaction(category, { amount, date: new Date(date), ...extra });

describe('summary (widget A and the Home bar)', () => {
  test('this month in Thailand, every source and the uncategorized ones', async () => {
    const [rent, snack, salary, none] = await Promise.all([
      categoryId('ที่พัก'),
      categoryId('ขนม'),
      categoryId('เงินเดือน', 'INCOME'),
      categoryId('ไม่ระบุหมวด'),
    ]);
    await spend(rent, '3200.00', '2026-12-01', { source: 'RECURRING' });
    await spend(snack, '45.50', '2026-12-31');
    await spend(none, '10.00');
    await spend(salary, '25000.00', '2026-12-01', { type: 'INCOME' });
    await spend(snack, '999.00', '2026-11-30'); // เดือนก่อน
    await spend(snack, '888.00', '2027-01-01'); // เดือนหน้า

    const expected = {
      income: '25000.00',
      expense: '3255.50',
      balance: '21744.50',
      fixedExpense: '3200.00',
      flexibleExpense: '55.50',
    };
    expect(await get('/dashboard/summary', monthSummarySchema.strict())).toEqual(expected);
    expect(await get('/dashboard/summary?month=2026-12', monthSummarySchema)).toEqual(expected);
    expect(await get('/dashboard/summary?month=2026-11', monthSummarySchema)).toMatchObject({
      expense: '999.00',
      balance: '-999.00',
    });
  });

  test('leaves out deleted transactions and those of someone else', async () => {
    const snack = await categoryId('ขนม');
    await spend(snack, '65.00');
    await spend(snack, '100.00', '2026-12-05', { deletedAt: new Date() });
    const other = await signUpUser(app, 'other@mail.com');
    await createRecords(prisma, other.userId).transaction(
      await categoryId('ขนม', 'EXPENSE', other),
      {
        amount: '500.00',
        date: new Date('2026-12-05'),
      },
    );
    expect(await get('/dashboard/summary', monthSummarySchema)).toMatchObject({
      expense: '65.00',
      flexibleExpense: '65.00',
    });
  });

  test('an empty month is all zeros', async () => {
    expect(await get('/dashboard/summary', monthSummarySchema)).toEqual({
      income: '0.00',
      expense: '0.00',
      balance: '0.00',
      fixedExpense: '0.00',
      flexibleExpense: '0.00',
    });
  });
});

describe('categories (widget B)', () => {
  test('top 5 by amount, ties in the usual order, the rest in one row', async () => {
    const names = ['ที่พัก', 'มื้อหลัก', 'ขนม', 'เครื่องดื่ม', 'เดินทาง', 'ช้อปปิ้ง', 'ของใช้'];
    const ids = Object.fromEntries(
      await Promise.all(names.map(async (name) => [name, await categoryId(name)] as const)),
    );
    const none = await categoryId('ไม่ระบุหมวด');
    await spend(ids['ที่พัก']!, '2800.00');
    await spend(ids['มื้อหลัก']!, '2000.00');
    await spend(ids['มื้อหลัก']!, '150.00');
    // ยอดเท่ากัน 3 หมวด: ลำดับเดิม ขนม → เครื่องดื่ม → เดินทาง / "ไม่ระบุหมวด" ไว้ท้าย
    await spend(none, '620.00');
    await spend(ids['เดินทาง']!, '620.00');
    await spend(ids['ขนม']!, '620.00');
    await spend(ids['เครื่องดื่ม']!, '620.00');
    await spend(ids['ช้อปปิ้ง']!, '80.00');
    await spend(await categoryId('เงินเดือน', 'INCOME'), '25000.00', '2026-12-01', {
      type: 'INCOME',
    });
    await spend(ids['ของใช้']!, '1.00', '2026-11-30'); // เดือนก่อน ไม่นับ

    const result = await get('/dashboard/categories', categoryBreakdownSchema.strict());
    expect(result.top.map(({ category, amount }) => [category.name, amount])).toEqual([
      ['ที่พัก', '2800.00'],
      ['มื้อหลัก', '2150.00'],
      ['ขนม', '620.00'],
      ['เครื่องดื่ม', '620.00'],
      ['เดินทาง', '620.00'],
    ]);
    // หมวดที่เหลือเรียงตามยอด: ไม่ระบุหมวด 620 ก่อนช้อปปิ้ง 80
    expect(result.others).toEqual({ amount: '700.00', categoryIds: [none, ids['ช้อปปิ้ง']] });
  });

  test('no "others" row with 5 categories or fewer, empty month is empty', async () => {
    await spend(await categoryId('ขนม'), '65.00');
    expect(await get('/dashboard/categories', categoryBreakdownSchema)).toMatchObject({
      others: null,
    });
    expect(await get('/dashboard/categories?month=2026-10', categoryBreakdownSchema)).toEqual({
      top: [],
      others: null,
    });
  });
});

describe('recurring (widget C)', () => {
  type OccurrenceData = Partial<Prisma.RecurringOccurrenceUncheckedCreateInput>;
  const occurrence = (recurringItemId: string, dueDate: string, data: OccurrenceData = {}) =>
    prisma.recurringOccurrence.create({
      data: { recurringItemId, dueDate: new Date(dueDate), ...data },
    });

  test('three groups for today, whatever month is picked', async () => {
    const subscription = await categoryId('Subscription');
    const netflix = await records.recurringItem(subscription, { name: 'Netflix', mode: 'AUTO' });
    const power = await records.recurringItem(subscription, {
      name: 'ค่าไฟ',
      mode: 'REMIND',
      amount: '1200.00',
    });
    // วันนี้ = 1 Dec 2026 (เวลาไทย)
    await occurrence(power.id, '2026-11-15', { status: 'OVERDUE' });
    await occurrence(power.id, '2026-12-01'); // ครบกำหนดวันนี้
    await occurrence(power.id, '2026-12-08'); // วันนี้ + 7
    await occurrence(power.id, '2026-12-09'); // เกิน 7 วัน
    const paid = await spend(subscription, '459.00', '2026-11-25', { source: 'RECURRING' });
    await occurrence(netflix.id, '2026-11-25', { status: 'PAID', transactionId: paid.id }); // วันนี้ − 6
    await occurrence(netflix.id, '2026-11-24', { status: 'PAID' }); // วันนี้ − 7
    await occurrence(power.id, '2026-11-30', { status: 'PAID' }); // REMIND จ่ายเอง ไม่ใช่ระบบลง
    await occurrence(power.id, '2026-11-20', { status: 'SKIPPED' });

    const result = await get('/dashboard/recurring', recurringOverviewSchema.strict());
    const dates = (group: keyof typeof result) => result[group].items.map((item) => item.dueDate);
    expect(dates('overdue')).toEqual(['2026-11-15']);
    expect(dates('dueSoon')).toEqual(['2026-12-01', '2026-12-08']);
    expect(dates('recentAuto')).toEqual(['2026-11-25']);
    expect(result.overdue.items[0]).toMatchObject({ name: 'ค่าไฟ', amount: '1200.00' });
    // ลงบัญชีแล้วใช้ยอดที่ลงจริง ไม่ใช่ยอดแม่แบบ (419)
    expect(result.recentAuto.items[0]).toMatchObject({ name: 'Netflix', amount: '459.00' });
  });

  test('at most 5 per group with the full count, nothing deleted or of someone else', async () => {
    const subscription = await categoryId('Subscription');
    const bill = await records.recurringItem(subscription, { name: 'บิล', mode: 'REMIND' });
    for (let day = 1; day <= 7; day += 1) {
      await occurrence(bill.id, `2026-11-0${day}`, { status: 'OVERDUE' });
    }
    await occurrence(bill.id, '2026-11-10', { status: 'OVERDUE', deletedAt: new Date() });
    const gone = await records.recurringItem(subscription, {
      name: 'ลบแล้ว',
      mode: 'REMIND',
      deletedAt: new Date(),
    });
    await occurrence(gone.id, '2026-11-11', { status: 'OVERDUE' });
    const other = await signUpUser(app, 'other@mail.com');
    const theirs = await createRecords(prisma, other.userId).recurringItem(
      await categoryId('Subscription', 'EXPENSE', other),
      { mode: 'REMIND' },
    );
    await occurrence(theirs.id, '2026-11-12', { status: 'OVERDUE' });

    const result = await get('/dashboard/recurring', recurringOverviewSchema);
    expect(result.overdue.total).toBe(7);
    expect(result.overdue.items.map((item) => item.dueDate)).toEqual([
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
    ]);
    expect(await get('/dashboard/badges', homeBadgesSchema.strict())).toEqual({
      overdueRecurring: 7,
      pendingReceipts: 0,
    });
  });
});

describe('pending receipts (widget D) and badges', () => {
  test('failed and extracted slips, newest first, at most 5', async () => {
    const at = (minute: number) => new Date(`2026-11-30T10:${String(minute).padStart(2, '0')}:00Z`);
    for (let i = 0; i < 6; i += 1) {
      await records.receipt({ status: i % 2 ? 'FAILED' : 'EXTRACTED', createdAt: at(i) });
    }
    await records.receipt({
      status: 'EXTRACTED',
      aiAmount: '120.00',
      aiMerchant: 'KBank',
      createdAt: at(30),
    });
    for (const status of ['UPLOADED', 'PROCESSING', 'CONFIRMED'] as const) {
      await records.receipt({ status, createdAt: at(40) });
    }
    await records.receipt({ status: 'FAILED', deletedAt: new Date(), createdAt: at(50) });
    const other = await signUpUser(app, 'other@mail.com');
    await createRecords(prisma, other.userId).receipt({ status: 'FAILED' });

    const result = await get('/dashboard/pending-receipts', pendingReceiptsSchema.strict());
    expect(result.total).toBe(7);
    expect(result.items).toHaveLength(5);
    expect(result.items[0]).toMatchObject({
      status: 'EXTRACTED',
      aiAmount: '120.00',
      aiMerchant: 'KBank',
      createdAt: '2026-11-30T10:30:00.000Z',
    });
    expect(await get('/dashboard/badges', homeBadgesSchema)).toEqual({
      overdueRecurring: 0,
      pendingReceipts: 7,
    });
  });

  test('none at all is an empty list', async () => {
    expect(await get('/dashboard/pending-receipts', pendingReceiptsSchema)).toEqual({
      items: [],
      total: 0,
    });
  });
});

test.each(['2026-13', '2026-1', 'Dec', '1899-12', '2026-12&month=2026-11', '[gt]=2026-01'])(
  'month=%s is a bad request',
  async (month) => {
    for (const path of ['summary', 'categories']) {
      expect((await user.api.get(`/dashboard/${path}?month=${month}`)).status).toBe(400);
    }
  },
);

test('an admin cannot use the dashboard', async () => {
  const admin = await loginAdmin(app);
  for (const path of ['summary', 'categories', 'recurring', 'pending-receipts', 'badges']) {
    expect((await admin.api.get(`/dashboard/${path}`)).status).toBe(403);
  }
});
