import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type ApiError,
  type CreateRecurringItemInput,
  paginatedSchema,
  type PayOccurrenceInput,
  recurringItemDetailSchema,
  recurringItemSchema,
  transactionSchema,
  type TransactionType,
} from '@expense/shared';
import type { Response } from 'supertest';
import { v7 as uuidv7 } from 'uuid';
import { seedDefaultCategories } from '../prisma/seed/seed';
import type { LineNotificationType, Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { RecurringCron } from '../src/recurring/recurring-cron';
import { type Account, loginAdmin, loginUser, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { freezeDate, unfreezeDate } from './support/clock';
import { truncateAll } from './support/prisma';
import { createRecords } from './support/records';

let app: NestExpressApplication;
let prisma: PrismaService;
let cron: RecurringCron;
let user: Account;
let subscriptionId: string;

beforeAll(async () => {
  freezeDate('2026-12-01T05:00:00Z');
  app = await createTestApp();
  prisma = app.get(PrismaService);
  cron = app.get(RecurringCron);
});
afterAll(async () => {
  await app.close();
  unfreezeDate();
});
beforeEach(async () => {
  // เที่ยงวันของ 1 Dec 2026 เวลาไทย
  freezeDate('2026-12-01T05:00:00Z');
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
  subscriptionId = await categoryId('Subscription');
});

async function categoryId(name: string, type: TransactionType = 'EXPENSE', account = user) {
  const where = { userId: account.userId, name, type, deletedAt: null };
  return (await prisma.category.findFirstOrThrow({ where })).id;
}
/** เลื่อนไปเที่ยงวัน (เวลาไทย) ของวันนั้น token เดิมหมดอายุจึงต้อง login ใหม่ */
async function moveTo(date: string) {
  freezeDate(`${date}T05:00:00Z`);
  user = await loginUser(app);
}
async function runCronOn(date: string) {
  await moveTo(date);
  await cron.run();
}

const input = (override: Partial<CreateRecurringItemInput> = {}): CreateRecurringItemInput => ({
  id: uuidv7(),
  name: 'Netflix',
  amount: '419.00',
  categoryId: subscriptionId,
  paymentChannelId: null,
  cycle: 'MONTHLY',
  dueDay: 15,
  dueMonth: null,
  mode: 'AUTO',
  ...override,
});
const parse = (response: Response, status = 200) => {
  expect(response.status).toBe(status);
  return recurringItemDetailSchema.strict().parse(response.body);
};
const create = async (override: Partial<CreateRecurringItemInput> = {}) =>
  parse(await user.api.post('/recurring-items', input(override)), 201);
const createBill = (override: Partial<CreateRecurringItemInput> = {}) =>
  create({ name: 'ค่าไฟ', amount: '1250.00', mode: 'REMIND', ...override });
const update = (id: string, override: Partial<CreateRecurringItemInput>) =>
  user.api.put(`/recurring-items/${id}`, input({ id: undefined, ...override }));
const detail = async (id: string) => parse(await user.api.get(`/recurring-items/${id}`));
const list = async (query = '') => {
  const response = await user.api.get(`/recurring-items${query}`).expect(200);
  return paginatedSchema(recurringItemSchema.strict()).parse(response.body);
};

const payment = (override: Partial<PayOccurrenceInput> = {}): PayOccurrenceInput => ({
  amount: '1180.50',
  date: '2026-12-01',
  paymentChannelId: null,
  ...override,
});
const pay = (roundId: string, override: Partial<PayOccurrenceInput> = {}) =>
  user.api.post(`/recurring-occurrences/${roundId}/pay`, payment(override));
const skip = (roundId: string) => user.api.post(`/recurring-occurrences/${roundId}/skip`);
const notCharged = (roundId: string) =>
  user.api.post(`/recurring-occurrences/${roundId}/not-charged`);

const day = (date: Date) => date.toISOString().slice(0, 10);
/** ทุกรอบที่ยังไม่ถูกลบ เช่น ["2026-12-15 PAID", "2027-01-15 UPCOMING"] */
async function rounds(recurringItemId: string) {
  const rows = await prisma.recurringOccurrence.findMany({
    where: { recurringItemId, deletedAt: null },
    orderBy: { dueDate: 'asc' },
  });
  return rows.map((row) => `${day(row.dueDate)} ${row.status}`);
}
async function roundOn(recurringItemId: string, dueDate: string) {
  const where = { recurringItemId, dueDate: new Date(dueDate), deletedAt: null };
  return (await prisma.recurringOccurrence.findFirstOrThrow({ where })).id;
}
/** รายการที่ลงบัญชีแล้วและยังไม่ถูกลบ เช่น ["2026-12-15 419.00"] */
async function booked() {
  const rows = await prisma.transaction.findMany({
    where: { deletedAt: null },
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
  });
  return rows.map((row) => `${day(row.date)} ${row.amount.toFixed(2)}`);
}
const notifications = async () => {
  const rows = await prisma.lineNotification.findMany({ include: { occurrence: true } });
  return rows.map((row) => `${day(row.occurrence.dueDate)} ${row.type}`).sort();
};
/** แถวที่การผูก LINE ใส่ไว้ก่อน */
const markNotNeeded = (occurrenceId: string, type: LineNotificationType) =>
  prisma.lineNotification.create({ data: { occurrenceId, type, sentAt: new Date() } });

function expectError(response: Response, status: number, message: string) {
  expect(response.status).toBe(status);
  expect((response.body as ApiError).message).toBe(message);
}

describe('create', () => {
  test('opens the first round on the nearest due date', async () => {
    const item = await create();
    expect(item).toMatchObject({
      name: 'Netflix',
      amount: '419.00',
      category: { id: subscriptionId, name: 'Subscription', isProtected: false },
      paymentChannel: null,
      openRounds: [{ dueDate: '2026-12-15', status: 'UPCOMING' }],
      history: [],
    });
    expect(await booked()).toEqual([]);
  });

  test('a due date that already passed this month starts next month', async () => {
    await moveTo('2026-12-03');
    expect(await rounds((await create({ dueDay: 1 })).id)).toEqual(['2027-01-01 UPCOMING']);
  });

  test('AUTO due today is booked at once and LINE is told not to send it', async () => {
    const item = await create({ dueDay: 1 });
    expect(await rounds(item.id)).toEqual(['2026-12-01 PAID', '2027-01-01 UPCOMING']);
    expect(await booked()).toEqual(['2026-12-01 419.00']);
    expect(await notifications()).toEqual(['2026-12-01 AUTO_PAID']);
    expect(await prisma.transaction.findFirstOrThrow()).toMatchObject({
      type: 'EXPENSE',
      source: 'RECURRING',
      note: 'Netflix',
      categoryId: subscriptionId,
    });
  });

  test('REMIND due today waits for the user, who needs no reminder of what they just added', async () => {
    const bill = await createBill({ dueDay: 1 });
    expect(await rounds(bill.id)).toEqual(['2026-12-01 UPCOMING']);
    expect(await notifications()).toEqual(['2026-12-01 DUE_TODAY']);
  });

  test('00:30 in Bangkok already counts as the new day', async () => {
    freezeDate('2026-12-14T17:30:00Z');
    user = await loginUser(app);
    await create();
    expect(await booked()).toEqual(['2026-12-15 419.00']);
  });

  test('sending the same id again gives the same item, one after another or together', async () => {
    const body = input({ dueDay: 1 });
    const [first, second] = await Promise.all([
      user.api.post('/recurring-items', body),
      user.api.post('/recurring-items', body),
    ]);
    const again = await user.api.post('/recurring-items', { ...body, amount: '999' });
    for (const response of [first, second, again]) {
      expect(parse(response, 201)).toMatchObject({ id: body.id, amount: '419.00' });
    }
    expect(await booked()).toEqual(['2026-12-01 419.00']);
  });

  test('an id that belongs to someone else or to a deleted item is not found', async () => {
    const item = await create();
    const other = await signUpUser(app, 'other@mail.com');
    const theirs = input({ id: item.id, categoryId: await categoryId('ขนม', 'EXPENSE', other) });
    expect((await other.api.post('/recurring-items', theirs)).status).toBe(404);
    await user.api.delete(`/recurring-items/${item.id}`).expect(204);
    expect((await user.api.post('/recurring-items', input({ id: item.id }))).status).toBe(404);
  });

  test('a name is used once, ignoring case, until the item is deleted', async () => {
    const { id } = await create();
    expectError(
      await user.api.post('/recurring-items', input({ name: 'NETFLIX' })),
      409,
      'มีรายการประจำชื่อนี้แล้ว',
    );
    await user.api.delete(`/recurring-items/${id}`).expect(204);
    await create({ name: 'NETFLIX' });
  });

  test('only an expense category of your own that can be selected', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    const post = async (id: string) => user.api.post('/recurring-items', input({ categoryId: id }));
    for (const id of [randomUUID(), await categoryId('ขนม', 'EXPENSE', other)]) {
      expectError(await post(id), 400, 'ไม่พบหมวดนี้ กรุณาเลือกใหม่');
    }
    const income = await prisma.category.findFirstOrThrow({
      where: { userId: user.userId, type: 'INCOME', isProtected: false },
    });
    expectError(await post(income.id), 400, 'หมวดไม่ตรงกับประเภทของรายการ');
    expectError(await post(await categoryId('ไม่ระบุหมวด')), 400, 'เลือกหมวดนี้ไม่ได้ กรุณาเลือกหมวดอื่น');
    const theirChannel = await other.api.post('/payment-channels', { name: 'KBank' });
    const paymentChannelId = (theirChannel.body as { id: string }).id;
    expectError(
      await user.api.post('/recurring-items', input({ paymentChannelId })),
      400,
      'ไม่พบช่องทางนี้ กรุณาเลือกใหม่',
    );
  });
});

describe('cron', () => {
  test('books an AUTO round on its due date, once, however often it runs', async () => {
    const { id } = await create();
    await runCronOn('2026-12-15');
    await cron.run();
    await Promise.all([cron.run(), cron.run()]);
    expect(await booked()).toEqual(['2026-12-15 419.00']);
    expect(await rounds(id)).toEqual(['2026-12-15 PAID', '2027-01-15 UPCOMING']);
    // LINE ยังต้องส่งรอบที่ cron ลงให้
    expect(await notifications()).toEqual([]);
  });

  test('the day changes at midnight in Bangkok, not in UTC', async () => {
    const auto = await create();
    const bill = await createBill({ dueDay: 14 });
    freezeDate('2026-12-14T16:59:00Z'); // 23:59 ของ 14 Dec
    await cron.run();
    expect(await rounds(auto.id)).toEqual(['2026-12-15 UPCOMING']);
    expect(await rounds(bill.id)).toEqual(['2026-12-14 UPCOMING']);
    freezeDate('2026-12-14T17:05:00Z'); // 00:05 ของ 15 Dec
    await cron.run();
    expect(await booked()).toEqual(['2026-12-15 419.00']);
    expect(await rounds(bill.id)).toEqual(['2026-12-14 OVERDUE', '2027-01-14 UPCOMING']);
  });

  test('a round missed while the server was down keeps its own date', async () => {
    await create();
    await runCronOn('2026-12-17');
    expect(await booked()).toEqual(['2026-12-15 419.00']);
  });

  test('catches up every missed month', async () => {
    const auto = await create();
    const bill = await createBill();
    await runCronOn('2027-02-20');
    expect(await booked()).toEqual(['2026-12-15 419.00', '2027-01-15 419.00', '2027-02-15 419.00']);
    expect((await rounds(auto.id)).at(-1)).toBe('2027-03-15 UPCOMING');
    expect(await rounds(bill.id)).toEqual([
      '2026-12-15 OVERDUE',
      '2027-01-15 OVERDUE',
      '2027-02-15 OVERDUE',
      '2027-03-15 UPCOMING',
    ]);
  });

  test('day 31 uses the last day of short months and comes back to 31', async () => {
    const { id } = await create({ dueDay: 31 });
    await runCronOn('2027-05-01');
    expect((await rounds(id)).map((round) => round.slice(0, 10))).toEqual([
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
    ]);
  });

  test('a yearly item on 29 Feb', async () => {
    const { id } = await create({ cycle: 'YEARLY', dueMonth: 2, dueDay: 29 });
    await runCronOn('2027-02-28');
    expect(await rounds(id)).toEqual(['2027-02-28 PAID', '2028-02-29 UPCOMING']);
  });

  test('skips suspended users and catches up after they come back', async () => {
    await create();
    const setStatus = (status: 'ACTIVE' | 'SUSPENDED') =>
      prisma.user.update({ where: { id: user.userId }, data: { status } });
    await setStatus('SUSPENDED');
    freezeDate('2026-12-15T05:00:00Z');
    await cron.run();
    expect(await booked()).toEqual([]);
    await setStatus('ACTIVE');
    await runCronOn('2026-12-18');
    expect(await booked()).toEqual(['2026-12-15 419.00']);
  });

  test('leaves deleted items alone', async () => {
    const { id } = await create();
    await user.api.delete(`/recurring-items/${id}`).expect(204);
    await runCronOn('2026-12-15');
    expect(await booked()).toEqual([]);
  });

  test('racing with the user never books a round twice', async () => {
    const item = await create();
    const bill = await createBill();
    await moveTo('2026-12-16');
    const billRound = await roundOn(bill.id, '2026-12-15');
    await Promise.all([
      cron.run(),
      pay(billRound, { date: '2026-12-16' }),
      update(item.id, { amount: '459.00', dueDay: 20 }),
      cron.run(),
    ]);
    expect(await booked()).toEqual(['2026-12-15 419.00', '2026-12-16 1180.50']);
    expect(await rounds(item.id)).toEqual(['2026-12-15 PAID', '2026-12-20 UPCOMING']);
    expect(await rounds(bill.id)).toEqual(['2026-12-15 PAID', '2027-01-15 UPCOMING']);
  });

  test('one broken item is logged without money details and does not stop the others', async () => {
    const broken = await create({ name: 'ลับมาก', amount: '777.77' });
    await create();
    // ชื่อรายการประจำยาวได้ 50 แต่จำลองให้การลงบัญชีของรายการนี้พังด้วย trigger ใน DB
    await prisma.$executeRawUnsafe(`
      CREATE FUNCTION fail_booking() RETURNS trigger AS $$
      BEGIN IF NEW.note = 'ลับมาก' THEN RAISE EXCEPTION 'boom'; END IF; RETURN NEW; END;
      $$ LANGUAGE plpgsql`);
    await prisma.$executeRawUnsafe(`
      CREATE TRIGGER fail_booking BEFORE INSERT ON "Transaction"
      FOR EACH ROW EXECUTE FUNCTION fail_booking()`);
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    try {
      await runCronOn('2026-12-15');
      expect(await booked()).toEqual(['2026-12-15 419.00']);
      const written = JSON.stringify(log.mock.calls);
      expect(written).toContain(broken.id);
      expect(written).not.toMatch(/ลับมาก|777/);
    } finally {
      log.mockRestore();
      await prisma.$executeRawUnsafe('DROP FUNCTION fail_booking() CASCADE');
    }
    await cron.run();
    expect(await booked()).toHaveLength(2);
  });

  test('a database that is down is logged, not thrown', async () => {
    const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const query = jest
      .spyOn(prisma.recurringItem, 'findMany')
      .mockRejectedValueOnce(new Error('connection refused'));
    try {
      await expect(cron.run()).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledTimes(1);
    } finally {
      query.mockRestore();
      log.mockRestore();
    }
  });
});

describe('update', () => {
  test('a new due date starts from today and never books the past', async () => {
    const { id } = await create({ dueDay: 5 });
    await runCronOn('2026-12-05');
    await moveTo('2026-12-22');
    parse(await update(id, { dueDay: 20 }));
    expect(await rounds(id)).toEqual(['2026-12-05 PAID', '2027-01-20 UPCOMING']);
    expect(await booked()).toEqual(['2026-12-05 419.00']);
  });

  test('missed rounds are settled with the old values first', async () => {
    const { id } = await create();
    await moveTo('2026-12-17');
    parse(await update(id, { amount: '459.00', dueDay: 20 }));
    expect(await booked()).toEqual(['2026-12-15 419.00']);
    expect(await rounds(id)).toEqual(['2026-12-15 PAID', '2026-12-20 UPCOMING']);
  });

  test('a missed bill stays a bill when the item becomes AUTO', async () => {
    const { id } = await createBill();
    await moveTo('2026-12-17');
    parse(await update(id, { name: 'ค่าไฟ', mode: 'AUTO' }));
    expect(await rounds(id)).toEqual(['2026-12-15 OVERDUE', '2027-01-15 UPCOMING']);
    expect(await booked()).toEqual([]);
  });

  test('a due date moved to today is booked at once and LINE is told not to send it', async () => {
    const { id } = await create();
    parse(await update(id, { dueDay: 1 }));
    expect(await rounds(id)).toEqual(['2026-12-01 PAID', '2027-01-01 UPCOMING']);
    expect(await booked()).toEqual(['2026-12-01 419.00']);
    expect(await notifications()).toEqual(['2026-12-01 AUTO_PAID']);
  });

  test('switching to AUTO on the due date is booked at once and LINE is told not to send it', async () => {
    const { id } = await createBill({ dueDay: 1 });
    parse(await update(id, { name: 'ค่าไฟ', dueDay: 1, mode: 'AUTO' }));
    expect(await rounds(id)).toEqual(['2026-12-01 PAID', '2027-01-01 UPCOMING']);
    expect(await notifications()).toEqual(['2026-12-01 AUTO_PAID', '2026-12-01 DUE_TODAY']);
  });

  test('a bill moved to today is not reminded today, but a new amount changes nothing', async () => {
    const { id } = await createBill();
    parse(await update(id, { name: 'ค่าไฟ', mode: 'REMIND', dueDay: 1 }));
    expect(await notifications()).toEqual(['2026-12-01 DUE_TODAY']);

    const other = await createBill({ name: 'ค่าน้ำ', dueDay: 2 });
    await moveTo('2026-12-02');
    parse(await update(other.id, { name: 'ค่าน้ำ', mode: 'REMIND', dueDay: 2, amount: '99' }));
    expect(await notifications()).toEqual(['2026-12-01 DUE_TODAY']);
  });

  test('switching to AUTO works when LINE was already told not to send the round', async () => {
    const { id } = await createBill({ dueDay: 1 });
    await markNotNeeded(await roundOn(id, '2026-12-01'), 'AUTO_PAID');
    parse(await update(id, { name: 'ค่าไฟ', dueDay: 1, mode: 'AUTO' }));
    expect(await rounds(id)).toEqual(['2026-12-01 PAID', '2027-01-01 UPCOMING']);
  });

  test('a date that already has a round is skipped', async () => {
    const { id } = await create({ dueDay: 1 });
    parse(await update(id, { dueDay: 20 }));
    parse(await update(id, { dueDay: 1 }));
    expect(await rounds(id)).toEqual(['2026-12-01 PAID', '2027-01-01 UPCOMING']);
    expect(await booked()).toHaveLength(1);
  });

  test('an overdue round keeps its date', async () => {
    const { id } = await createBill();
    await runCronOn('2026-12-16');
    parse(await update(id, { name: 'ค่าไฟ', mode: 'REMIND', dueDay: 20 }));
    expect(await rounds(id)).toEqual(['2026-12-15 OVERDUE', '2026-12-20 UPCOMING']);
  });

  test('after a yearly round was paid early, a monthly item still has every month', async () => {
    const { id } = await createBill({ cycle: 'YEARLY', dueMonth: 11, dueDay: 15 });
    await pay(await roundOn(id, '2027-11-15')).expect(201);
    parse(await update(id, { name: 'ค่าไฟ', mode: 'REMIND', dueDay: 15 }));
    await runCronOn('2027-01-20');
    expect(await rounds(id)).toEqual([
      '2026-12-15 OVERDUE',
      '2027-01-15 OVERDUE',
      '2027-02-15 UPCOMING',
      '2027-11-15 PAID',
    ]);
  });

  test('other fields leave the round and past transactions as they are', async () => {
    const { id } = await create({ dueDay: 1 });
    const upcoming = await roundOn(id, '2027-01-01');
    parse(await update(id, { name: 'Netflix HD', amount: '459.00', dueDay: 1 }));
    expect(await roundOn(id, '2027-01-01')).toBe(upcoming);
    expect(await booked()).toEqual(['2026-12-01 419.00']);
    await runCronOn('2027-01-01');
    expect(await booked()).toEqual(['2026-12-01 419.00', '2027-01-01 459.00']);
  });

  test('uncategorized can only be kept, not chosen', async () => {
    const { id } = await create();
    const uncategorized = await categoryId('ไม่ระบุหมวด');
    expect((await update(id, { categoryId: uncategorized })).status).toBe(400);
    await user.api.delete(`/categories/${subscriptionId}`).expect(204);
    parse(await update(id, { categoryId: uncategorized, amount: '459.00' }));
    await runCronOn('2026-12-15');
    expect(await booked()).toEqual(['2026-12-15 459.00']);
  });

  test('a rejected edit changes nothing', async () => {
    await create({ name: 'Spotify' });
    const { id } = await create();
    expectError(await update(id, { name: 'spotify', dueDay: 1 }), 409, 'มีรายการประจำชื่อนี้แล้ว');
    expect(await rounds(id)).toEqual(['2026-12-15 UPCOMING']);
  });
});

describe('delete', () => {
  test('removes open rounds and keeps the history and transactions', async () => {
    const { id } = await create({ dueDay: 1 });
    await user.api.delete(`/recurring-items/${id}`).expect(204);
    expect(await rounds(id)).toEqual(['2026-12-01 PAID']);
    expect(await booked()).toHaveLength(1);
    expect((await user.api.get(`/recurring-items/${id}`)).status).toBe(404);
    expect((await user.api.delete(`/recurring-items/${id}`)).status).toBe(404);
  });
});

describe('list', () => {
  const names = async (query = '') => (await list(query)).data.map((item) => item.name);

  test('unpaid bills first, then the nearest due date, page by page', async () => {
    await createBill({ name: 'ค่าเน็ต', dueDay: 10 });
    await create({ name: 'Spotify', dueDay: 25 });
    await create({ name: 'Netflix', dueDay: 15 });
    await create({ name: 'ประกัน', cycle: 'YEARLY', dueMonth: 12, dueDay: 14 });
    await runCronOn('2026-12-11');
    expect(await names()).toEqual(['ค่าเน็ต', 'ประกัน', 'Netflix', 'Spotify']);
    expect(await names('?page=2&limit=3')).toEqual(['Spotify']);
    expect(await list('?limit=3')).toMatchObject({ total: 4, totalPages: 2 });
    expect((await list()).data[0]).toMatchObject({
      nextDueDate: '2027-01-10',
      amount: '1250.00',
      status: 'OVERDUE',
    });
  });

  describe('the status of a row', () => {
    const status = async () => (await list()).data[0]?.status;

    test('a bill due today or within 7 days is waiting, even after the last one was paid', async () => {
      const { id } = await createBill({ dueDay: 1 });
      await pay(await roundOn(id, '2026-12-01')).expect(201);
      expect(await status()).toBe('PAID');
      await moveTo('2026-12-24');
      expect(await status()).toBe('PAID'); // อีก 8 วัน
      await moveTo('2026-12-25');
      expect(await status()).toBe('UPCOMING'); // อีก 7 วัน
      await moveTo('2027-01-01');
      expect(await status()).toBe('UPCOMING'); // วันนี้
      await runCronOn('2027-01-02');
      expect(await status()).toBe('OVERDUE');
    });

    test('AUTO shows how its last round ended, also when the next one is near', async () => {
      const { id } = await create();
      expect(await status()).toBe('UPCOMING');
      await runCronOn('2026-12-15');
      expect(await status()).toBe('PAID');
      await notCharged(await roundOn(id, '2026-12-15')).expect(204);
      await moveTo('2027-01-14');
      expect(await status()).toBe('SKIPPED');
    });
  });
});

describe('detail', () => {
  test('open rounds oldest first, history newest first', async () => {
    const { id } = await createBill();
    await runCronOn('2027-02-16');
    await pay(await roundOn(id, '2026-12-15'), { date: '2027-02-16' }).expect(201);
    await skip(await roundOn(id, '2027-01-15')).expect(204);
    const item = await detail(id);
    expect(item.openRounds).toMatchObject([
      { dueDate: '2027-02-15', status: 'OVERDUE' },
      { dueDate: '2027-03-15', status: 'UPCOMING' },
    ]);
    const { id: transactionId } = await prisma.transaction.findFirstOrThrow();
    expect(item.history).toMatchObject([
      { dueDate: '2027-01-15', status: 'SKIPPED', amount: null, transactionId: null },
      { dueDate: '2026-12-15', status: 'PAID', amount: '1180.50', transactionId },
    ]);
  });

  test('never links to a deleted transaction', async () => {
    const { id } = await create({ dueDay: 1 });
    const { id: transactionId } = await prisma.transaction.findFirstOrThrow();
    await user.api.delete(`/transactions/${transactionId}`).expect(204);
    expect((await detail(id)).history).toMatchObject([
      { status: 'SKIPPED', amount: null, transactionId: null },
    ]);
  });
});

describe('pay', () => {
  test('books what was really paid and opens the next round at once', async () => {
    const { id } = await createBill({ dueDay: 18 });
    const channel = await user.api.post('/payment-channels', { name: 'KBank' });
    const paymentChannelId = (channel.body as { id: string }).id;
    const response = await pay(await roundOn(id, '2026-12-18'), { paymentChannelId });
    expect(response.status).toBe(201);
    expect(transactionSchema.strict().parse(response.body)).toMatchObject({
      type: 'EXPENSE',
      amount: '1180.50',
      date: '2026-12-01',
      note: 'ค่าไฟ',
      source: 'RECURRING',
      category: { id: subscriptionId },
      paymentChannel: { name: 'KBank' },
      recurringItemId: id,
    });
    expect(await rounds(id)).toEqual(['2026-12-18 PAID', '2027-01-18 UPCOMING']);
  });

  test('paying an overdue round does not add another round', async () => {
    const { id } = await createBill();
    await runCronOn('2026-12-16');
    await pay(await roundOn(id, '2026-12-15')).expect(201);
    expect(await rounds(id)).toEqual(['2026-12-15 PAID', '2027-01-15 UPCOMING']);
  });

  test('paying again, together or later, gives the same transaction', async () => {
    const { id } = await createBill();
    const roundId = await roundOn(id, '2026-12-15');
    const responses = [
      ...(await Promise.all([pay(roundId), pay(roundId)])),
      await pay(roundId, { amount: '9999' }),
    ];
    for (const response of responses) {
      expect(response.status).toBe(201);
      expect(response.body).toEqual(responses[0]?.body);
    }
    expect(await booked()).toEqual(['2026-12-01 1180.50']);
    expect(await rounds(id)).toEqual(['2026-12-15 PAID', '2027-01-15 UPCOMING']);
  });

  test('a late request does not bring back a deleted payment', async () => {
    const { id } = await createBill();
    const roundId = await roundOn(id, '2026-12-15');
    const paid = transactionSchema.parse((await pay(roundId)).body);
    await user.api.delete(`/transactions/${paid.id}`).expect(204);
    expectError(await pay(roundId), 409, 'รอบนี้ถูกข้ามไปแล้ว');
    expect(await booked()).toEqual([]);
  });

  test('AUTO: a waiting round is refused, an overdue one from REMIND can be paid or skipped', async () => {
    const { id } = await createBill();
    await runCronOn('2027-01-16');
    parse(await update(id, { name: 'ค่าไฟ', mode: 'AUTO' }));
    const waiting = await roundOn(id, '2027-02-15');
    expect((await pay(waiting)).status).toBe(409);
    expect((await skip(waiting)).status).toBe(409);
    await pay(await roundOn(id, '2026-12-15')).expect(201);
    await skip(await roundOn(id, '2027-01-15')).expect(204);
    expect(await rounds(id)).toEqual([
      '2026-12-15 PAID',
      '2027-01-15 SKIPPED',
      '2027-02-15 UPCOMING',
    ]);
  });

  test('not after today, and only with your own channel', async () => {
    const roundId = await roundOn((await createBill()).id, '2026-12-15');
    expect((await pay(roundId, { date: '2026-12-02' })).status).toBe(400);
    expect((await pay(roundId, { paymentChannelId: randomUUID() })).status).toBe(400);
    expect(await booked()).toEqual([]);
  });
});

describe('LINE after the user pays', () => {
  test('a bill paid by hand never reads as booked by the system, even after switching to AUTO', async () => {
    const { id } = await createBill();
    await pay(await roundOn(id, '2026-12-15')).expect(201);
    parse(await update(id, { name: 'ค่าไฟ', mode: 'AUTO' }));
    expect(await notifications()).toEqual(['2026-12-15 AUTO_PAID']);
  });

  test('a round LINE was already told not to send can still be paid', async () => {
    const { id } = await createBill();
    await runCronOn('2026-12-20');
    const overdue = await roundOn(id, '2026-12-15');
    await markNotNeeded(overdue, 'AUTO_PAID');
    await pay(overdue, { date: '2026-12-20' }).expect(201);
    expect(await notifications()).toEqual(['2026-12-15 AUTO_PAID']);
  });
});

describe('skip', () => {
  test('closes the round without a transaction and opens the next one', async () => {
    const { id } = await createBill();
    const roundId = await roundOn(id, '2026-12-15');
    await skip(roundId).expect(204);
    await skip(roundId).expect(204);
    expect(await rounds(id)).toEqual(['2026-12-15 SKIPPED', '2027-01-15 UPCOMING']);
    expect(await booked()).toEqual([]);
  });

  test('a paid round cannot be skipped', async () => {
    const roundId = await roundOn((await createBill()).id, '2026-12-15');
    await pay(roundId).expect(201);
    expect((await skip(roundId)).status).toBe(409);
    expect(await booked()).toHaveLength(1);
  });
});

describe('not charged', () => {
  test('deletes the transaction and marks the round skipped, also when sent twice', async () => {
    const { id } = await create({ dueDay: 1 });
    const roundId = await roundOn(id, '2026-12-01');
    await notCharged(roundId).expect(204);
    await notCharged(roundId).expect(204);
    expect(await booked()).toEqual([]);
    expect(await rounds(id)).toEqual(['2026-12-01 SKIPPED', '2027-01-01 UPCOMING']);
    await cron.run();
    expect(await booked()).toEqual([]);
  });

  test('refuses a round that is not booked and rounds of a REMIND item', async () => {
    const { id } = await create();
    expect((await notCharged(await roundOn(id, '2026-12-15'))).status).toBe(409);
    const roundId = await roundOn((await createBill()).id, '2026-12-15');
    await pay(roundId).expect(201);
    expect((await notCharged(roundId)).status).toBe(409);
    expect(await booked()).toHaveLength(1);
  });
});

describe('transactions of a recurring item', () => {
  test('link to the item until it is deleted', async () => {
    const { id } = await create({ dueDay: 1 });
    const { id: transactionId } = await prisma.transaction.findFirstOrThrow();
    const link = async () =>
      transactionSchema.parse((await user.api.get(`/transactions/${transactionId}`)).body)
        .recurringItemId;
    expect(await link()).toBe(id);
    await user.api.delete(`/recurring-items/${id}`).expect(204);
    expect(await link()).toBeNull();
  });
});

describe('access', () => {
  const requests = (itemId: string, roundId: string) =>
    [
      ['get', `/recurring-items/${itemId}`, undefined],
      ['put', `/recurring-items/${itemId}`, input({ id: undefined })],
      ['delete', `/recurring-items/${itemId}`, undefined],
      ['post', `/recurring-occurrences/${roundId}/pay`, payment()],
      ['post', `/recurring-occurrences/${roundId}/skip`, undefined],
      ['post', `/recurring-occurrences/${roundId}/not-charged`, undefined],
    ] as const;

  test("another user's items look like they do not exist and stay unchanged", async () => {
    const auto = await create({ dueDay: 1 });
    const bill = await createBill();
    const everything = () =>
      Promise.all([
        prisma.recurringItem.findMany({ orderBy: { id: 'asc' } }),
        prisma.recurringOccurrence.findMany({ orderBy: { id: 'asc' } }),
        prisma.transaction.findMany(),
      ]);
    const before = await everything();
    const other = await signUpUser(app, 'other@mail.com');
    const targets = [
      ...requests(auto.id, await roundOn(auto.id, '2026-12-01')),
      ...requests(bill.id, await roundOn(bill.id, '2026-12-15')),
    ];
    for (const [method, path, body] of targets) {
      expect([path, (await other.api[method](path, body)).status]).toEqual([path, 404]);
    }
    expect((await other.api.get('/recurring-items')).body).toMatchObject({ data: [], total: 0 });
    expect(await everything()).toEqual(before);
  });

  test('an id that is not a UUID is 400, an admin is 403', async () => {
    for (const [method, path, body] of requests('abc', 'abc')) {
      expect([path, (await user.api[method](path, body)).status]).toEqual([path, 400]);
    }
    const admin = await loginAdmin(app);
    for (const [method, path, body] of requests(randomUUID(), randomUUID())) {
      expect([path, (await admin.api[method](path, body)).status]).toEqual([path, 403]);
    }
    expect((await admin.api.get('/recurring-items')).status).toBe(403);
  });
});

test('an item without a waiting round gets one after its last round, ignoring deleted rounds', async () => {
  const item = await createRecords(prisma, user.userId).recurringItem(subscriptionId);
  const round = (dueDate: string, data: Partial<Prisma.RecurringOccurrenceUncheckedCreateInput>) =>
    prisma.recurringOccurrence.create({
      data: { recurringItemId: item.id, dueDate: new Date(dueDate), ...data },
    });
  await round('2026-11-15', { status: 'SKIPPED' });
  await round('2027-06-15', { deletedAt: new Date() });
  await cron.run();
  expect(await rounds(item.id)).toEqual(['2026-11-15 SKIPPED', '2026-12-15 UPCOMING']);
});
