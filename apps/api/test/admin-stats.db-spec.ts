import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AdminStats, adminStatsSchema } from '@expense/shared';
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
let admin: Account;
let min: Account;

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
});
afterAll(() => app.close());
beforeEach(async () => {
  // 10:00 ของ 20 Dec 2026 เวลาไทย
  freezeDate('2026-12-20T03:00:00Z');
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  admin = await loginAdmin(app);
  min = await signUpUser(app);
});
afterEach(() => unfreezeDate());

async function stats(): Promise<AdminStats> {
  const response = await admin.api.get('/admin/stats');
  expect(response.status).toBe(200);
  return adminStatsSchema.strict().parse(response.body);
}

const setCreatedAt = (id: string, createdAt: string) =>
  prisma.user.update({ where: { id }, data: { createdAt: new Date(createdAt) } });

async function categoryId() {
  const category = await prisma.category.findFirstOrThrow({
    where: { userId: min.userId, name: 'มื้อหลัก' },
  });
  return category.id;
}

test('counts users by status, USER only', async () => {
  const fah = await signUpUser(app, 'fah@mail.com');
  await signUpUser(app, 'nut@mail.com');
  await prisma.user.update({ where: { id: fah.userId }, data: { status: 'SUSPENDED' } });
  expect((await stats()).users).toEqual({ total: 3, active: 2, suspended: 1 });
});

test('new users follow the Thai month', async () => {
  const fah = await signUpUser(app, 'fah@mail.com');
  const nut = await signUpUser(app, 'nut@mail.com');
  // 1 Dec 2026 00:30 เวลาไทย นับเป็น Dec / 23:59 ของ 30 Nov เวลาไทย ไม่นับ
  await setCreatedAt(min.userId, '2026-11-30T17:30:00Z');
  await setCreatedAt(fah.userId, '2026-11-30T16:59:00Z');
  // 1 Jan 2027 00:00 เวลาไทย อยู่นอกเดือน
  await setCreatedAt(nut.userId, '2026-12-31T17:00:00Z');
  await prisma.user.updateMany({
    where: { role: 'ADMIN' },
    data: { createdAt: new Date('2026-12-10T00:00:00Z') },
  });
  expect((await stats()).newUsersThisMonth).toBe(1);
});

test('transactions this month skip deleted rows and other months', async () => {
  const records = createRecords(prisma, min.userId);
  const category = await categoryId();
  await records.transaction(category, { date: new Date('2026-12-01') });
  await records.transaction(category, { date: new Date('2026-12-31') });
  await records.transaction(category, { date: new Date('2026-11-30') });
  await records.transaction(category, { date: new Date('2027-01-01') });
  await records.transaction(category, { date: new Date('2026-12-10'), deletedAt: new Date() });
  expect((await stats()).transactionsThisMonth).toBe(2);
});

test('receipt statuses of every month, without deleted ones', async () => {
  const records = createRecords(prisma, min.userId);
  const make = (data: Partial<Prisma.ReceiptUncheckedCreateInput>) => records.receipt(data);
  await make({ status: 'UPLOADED' });
  await make({ status: 'UPLOADED', createdAt: new Date('2026-10-01T00:00:00Z') });
  await make({ status: 'PROCESSING' });
  await make({ status: 'EXTRACTED' });
  await make({ status: 'FAILED' });
  await make({ status: 'FAILED', deletedAt: new Date() });
  await make({ status: 'CONFIRMED' });
  await make({ status: 'CONFIRMED' });
  expect((await stats()).receipts).toEqual({ reading: 3, extracted: 1, failed: 1, confirmed: 2 });
});

test('AI success rate counts this month only, deleted slips included', async () => {
  const records = createRecords(prisma, min.userId);
  const read = { aiAmount: '65.00', aiDate: new Date('2026-12-19') };
  await records.receipt({ status: 'EXTRACTED', ...read });
  await records.receipt({ status: 'CONFIRMED', ...read });
  await records.receipt({ status: 'FAILED' });
  // อ่านไม่ได้แล้วผู้ใช้กรอกเอง ยังนับเป็นครั้งที่ AI พลาด
  await records.receipt({ status: 'CONFIRMED' });
  await records.receipt({ status: 'EXTRACTED', ...read, deletedAt: new Date() });
  // ยังอ่านไม่จบ ไม่อยู่ในตัวหาร
  await records.receipt({ status: 'UPLOADED' });
  await records.receipt({ status: 'PROCESSING' });
  // เดือนก่อน (23:59 ของ 30 Nov เวลาไทย)
  await records.receipt({
    status: 'EXTRACTED',
    ...read,
    createdAt: new Date('2026-11-30T16:59:00Z'),
  });
  // 3 ใน 5 = 60%
  expect((await stats()).aiSuccessPercent).toBe(60);
});

test('AI success rate rounds down', async () => {
  const records = createRecords(prisma, min.userId);
  for (let index = 0; index < 2; index += 1) {
    await records.receipt({ status: 'EXTRACTED', aiAmount: '65.00' });
  }
  await records.receipt({ status: 'FAILED' });
  // 2 ใน 3 = 66.67% → 66
  expect((await stats()).aiSuccessPercent).toBe(66);
});

test('AI rate is null without finished slips', async () => {
  await createRecords(prisma, min.userId).receipt({ status: 'UPLOADED' });
  expect((await stats()).aiSuccessPercent).toBeNull();
});

test('line linked counts every USER with LINE, suspended included', async () => {
  const fah = await signUpUser(app, 'fah@mail.com');
  await signUpUser(app, 'nut@mail.com');
  await prisma.user.update({ where: { id: min.userId }, data: { lineUserId: 'U1' } });
  await prisma.user.update({
    where: { id: fah.userId },
    data: { lineUserId: 'U2', status: 'SUSPENDED' },
  });
  await prisma.user.updateMany({ where: { role: 'ADMIN' }, data: { lineUserId: 'U3' } });
  expect((await stats()).lineLinked).toBe(2);
});

test('an empty system shows zeros', async () => {
  await truncateAll(prisma);
  admin = await loginAdmin(app);
  expect(await stats()).toEqual({
    users: { total: 0, active: 0, suspended: 0 },
    newUsersThisMonth: 0,
    transactionsThisMonth: 0,
    receipts: { reading: 0, extracted: 0, failed: 0, confirmed: 0 },
    aiSuccessPercent: null,
    lineLinked: 0,
  });
});

test('exposes no money', async () => {
  await createRecords(prisma, min.userId).transaction(await categoryId(), {
    amount: '9999999.99',
    date: new Date('2026-12-05'),
  });
  const response = await admin.api.get('/admin/stats');
  expect(JSON.stringify(response.body)).not.toContain('9999999');
});
