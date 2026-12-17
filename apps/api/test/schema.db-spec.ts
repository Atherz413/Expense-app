import type { PrismaClient } from '../src/generated/prisma/client';
import { createTestPrisma, truncateAll } from './support/prisma';
import { assertTestDatabase } from './support/test-database';

const UNIQUE_VIOLATION = { code: 'P2002' };
// Prisma ไม่มี code เฉพาะของ CHECK จึงดู code ของ Postgres ด้วย
const CHECK_VIOLATION = { code: 'P2039', message: expect.stringContaining('23514') as string };

let prisma: PrismaClient;
let userId: string;

beforeAll(() => {
  prisma = createTestPrisma();
});
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma);
  userId = await createUser('a@mail.com');
});

async function createUser(email: string) {
  const user = await prisma.user.create({ data: { email, name: 'Test', passwordHash: 'x' } });
  return user.id;
}

const createChannel = (name: string, owner = userId) =>
  prisma.paymentChannel.create({ data: { userId: owner, name } });

const expense = { type: 'EXPENSE', costType: 'FLEXIBLE', sortOrder: 1 } as const;
const income = { type: 'INCOME', costType: null, sortOrder: 1 } as const;

const createCategory = (name = 'ขนม') =>
  prisma.category.create({ data: { ...expense, userId, name } });

async function recurringData(name = 'Netflix') {
  const category = await createCategory(`หมวด ${name}`);
  return {
    userId,
    name,
    amount: '419.00',
    categoryId: category.id,
    cycle: 'MONTHLY',
    dueDay: 15,
    mode: 'AUTO',
  } as const;
}

async function transactionData() {
  const category = await createCategory();
  return {
    userId,
    type: 'EXPENSE',
    amount: '65.00',
    date: new Date('2026-12-01'),
    categoryId: category.id,
  } as const;
}

test('ids are UUID v7', () => {
  expect(userId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
});

describe('names are unique ignoring case, among rows that are not deleted', () => {
  test('payment channel: same user is rejected, another user is allowed', async () => {
    await createChannel('KBank');
    await expect(createChannel('kbank')).rejects.toMatchObject(UNIQUE_VIOLATION);
    await expect(createChannel('kbank', await createUser('b@mail.com'))).resolves.toBeDefined();
  });

  test('payment channel: a deleted name can be used again', async () => {
    const { id } = await createChannel('KBank');
    await prisma.paymentChannel.update({ where: { id }, data: { deletedAt: new Date() } });
    await expect(createChannel('KBank')).resolves.toBeDefined();
  });

  test('category: duplicate is rejected until the first one is deleted', async () => {
    const { id } = await createCategory('Snack');
    await expect(createCategory('snack')).rejects.toMatchObject(UNIQUE_VIOLATION);
    await prisma.category.update({ where: { id }, data: { deletedAt: new Date() } });
    await expect(createCategory('snack')).resolves.toBeDefined();
  });

  test('category: the same name is allowed in both types', async () => {
    await createCategory('อื่นๆ');
    await expect(
      prisma.category.create({ data: { ...income, userId, name: 'อื่นๆ' } }),
    ).resolves.toBeDefined();
  });

  test('default category: duplicate is rejected until the first one is deleted', async () => {
    const create = (name: string) => prisma.defaultCategory.create({ data: { ...expense, name } });
    const { id } = await create('Subscription');
    await expect(create('subscription')).rejects.toMatchObject(UNIQUE_VIOLATION);
    await prisma.defaultCategory.update({ where: { id }, data: { deletedAt: new Date() } });
    await expect(create('subscription')).resolves.toBeDefined();
  });

  test('recurring item: duplicate is rejected until the first one is deleted', async () => {
    const data = await recurringData();
    const { id } = await prisma.recurringItem.create({ data });
    const duplicate = { data: { ...data, name: 'NETFLIX' } };
    await expect(prisma.recurringItem.create(duplicate)).rejects.toMatchObject(UNIQUE_VIOLATION);
    await prisma.recurringItem.update({ where: { id }, data: { deletedAt: new Date() } });
    await expect(prisma.recurringItem.create(duplicate)).resolves.toBeDefined();
  });
});

test('a recurring item has one active occurrence per due date', async () => {
  const item = await prisma.recurringItem.create({ data: await recurringData() });
  const data = { recurringItemId: item.id, dueDate: new Date('2026-12-15') };
  const { id } = await prisma.recurringOccurrence.create({ data });
  await expect(prisma.recurringOccurrence.create({ data })).rejects.toMatchObject(UNIQUE_VIOLATION);
  await prisma.recurringOccurrence.update({ where: { id }, data: { deletedAt: new Date() } });
  await expect(prisma.recurringOccurrence.create({ data })).resolves.toBeDefined();
});

describe('check constraints', () => {
  test.each([
    ['income with a cost type', { ...income, costType: 'FIXED' as const }],
    ['expense without a cost type', { ...expense, costType: null }],
  ])('%s is rejected', async (_name, data) => {
    await expect(
      prisma.category.create({ data: { ...data, userId, name: 'x' } }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      prisma.defaultCategory.create({ data: { ...data, name: 'x' } }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  test.each(['0', '-1', '10000000'])('amount %s is rejected', async (amount) => {
    await expect(
      prisma.transaction.create({ data: { ...(await transactionData()), amount } }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(
      prisma.recurringItem.create({ data: { ...(await recurringData()), amount } }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  test.each(['0.01', '9999999.99'])('amount %s is stored exactly', async (amount) => {
    const row = await prisma.transaction.create({ data: { ...(await transactionData()), amount } });
    expect(row.amount.toFixed(2)).toBe(amount);
  });

  test.each([
    ['monthly with a month', { cycle: 'MONTHLY', dueMonth: 2 }],
    ['yearly without a month', { cycle: 'YEARLY', dueMonth: null }],
    ['month 0', { cycle: 'YEARLY', dueMonth: 0 }],
    ['month 13', { cycle: 'YEARLY', dueMonth: 13 }],
    ['day 0', { dueDay: 0 }],
    ['day 32', { dueDay: 32 }],
  ] as const)('recurring item: %s is rejected', async (_name, override) => {
    await expect(
      prisma.recurringItem.create({ data: { ...(await recurringData()), ...override } }),
    ).rejects.toMatchObject(CHECK_VIOLATION);
  });

  test('recurring item: yearly on 31 December is allowed', async () => {
    const data = { ...(await recurringData()), cycle: 'YEARLY', dueDay: 31, dueMonth: 12 } as const;
    await expect(prisma.recurringItem.create({ data })).resolves.toBeDefined();
  });

  test('receipt retry count must be 0 to 3', async () => {
    const create = (retryCount: number) =>
      prisma.receipt.create({ data: { userId, imageKey: 'receipts/x.jpg', retryCount } });
    await expect(create(3)).resolves.toBeDefined();
    await expect(create(4)).rejects.toMatchObject(CHECK_VIOLATION);
    await expect(create(-1)).rejects.toMatchObject(CHECK_VIOLATION);
  });
});

test('every foreign key restricts deletes', async () => {
  const keys = await prisma.$queryRaw<{ name: string; onDelete: string }[]>`
    SELECT conname AS name, confdeltype::text AS "onDelete" FROM pg_constraint
    WHERE contype = 'f' AND connamespace = 'public'::regnamespace`;
  expect(keys).toHaveLength(15);
  expect(keys.filter((key) => key.onDelete !== 'r')).toEqual([]);
});

test('a calendar date is read back as the same day', async () => {
  const { id } = await prisma.transaction.create({ data: await transactionData() });
  const row = await prisma.transaction.findUniqueOrThrow({ where: { id } });
  expect(row.date.toISOString().slice(0, 10)).toBe('2026-12-01');
});

test('the test helpers refuse any other database', () => {
  expect(() => assertTestDatabase('postgresql://u:p@localhost:5432/expense')).toThrow(/Refusing/);
  expect(() => assertTestDatabase(undefined)).toThrow(/TEST_DATABASE_URL/);
});
