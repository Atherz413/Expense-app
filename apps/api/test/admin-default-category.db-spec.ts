import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type ApiError,
  categorySchema,
  type DefaultCategory,
  defaultCategorySchema,
  type TransactionType,
} from '@expense/shared';
import type { Response } from 'supertest';
import { z } from 'zod';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { DEFAULT_CATEGORIES } from '../prisma/seed/default-categories';
import { PrismaService } from '../src/prisma/prisma.service';
import { type Account, loginAdmin, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { truncateAll } from './support/prisma';

let app: NestExpressApplication;
let prisma: PrismaService;
let admin: Account;

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
});
afterAll(() => app.close());
beforeEach(async () => {
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  admin = await loginAdmin(app);
});

const PATH = '/admin/default-categories';
const errorOf = (response: Response) => response.body as ApiError;

async function list(): Promise<DefaultCategory[]> {
  const response = await admin.api.get(PATH);
  expect(response.status).toBe(200);
  return z.array(defaultCategorySchema.strict()).parse(response.body);
}

async function find(name: string, type: TransactionType = 'EXPENSE') {
  const found = (await list()).find((item) => item.name === name && item.type === type);
  if (!found) throw new Error(`no default category ${name}`);
  return found;
}

const create = (name: string, type: TransactionType = 'EXPENSE') =>
  admin.api.post(PATH, { name, type, ...(type === 'EXPENSE' && { costType: 'FLEXIBLE' }) });

const sortOrderOf = async (id: string) =>
  (await prisma.defaultCategory.findUniqueOrThrow({ where: { id } })).sortOrder;

test('lists active defaults in sortOrder', async () => {
  const categories = await list();
  expect(categories).toHaveLength(20);
  const expenses = categories.filter((category) => category.type === 'EXPENSE');
  const seededExpenses = DEFAULT_CATEGORIES.filter((category) => category.type === 'EXPENSE');
  expect(expenses.map((category) => category.name)).toEqual(
    seededExpenses.map((category) => category.name),
  );
});

test('creates at the end', async () => {
  const response = await create('ของสะสม');
  expect(response.status).toBe(201);
  const created = defaultCategorySchema.strict().parse(response.body);
  expect(created).toMatchObject({ name: 'ของสะสม', type: 'EXPENSE', costType: 'FLEXIBLE' });
  const { _max } = await prisma.defaultCategory.aggregate({
    where: { id: { not: created.id } },
    _max: { sortOrder: true },
  });
  expect(await sortOrderOf(created.id)).toBe((_max.sortOrder ?? 0) + 1);
  expect((await list()).at(-1)?.id).toBe(created.id);
});

test('counts deleted rows when choosing the next sortOrder', async () => {
  const last = await create('ของสะสม');
  const lastOrder = await sortOrderOf((last.body as DefaultCategory).id);
  await admin.api.delete(`${PATH}/${(last.body as DefaultCategory).id}`);
  const next = await create('ของแต่งบ้าน');
  expect(await sortOrderOf((next.body as DefaultCategory).id)).toBe(lastOrder + 1);
});

test('rejects a duplicate name in the same type, ignoring case', async () => {
  for (const response of [await create('subscription'), await create('อื่นๆ', 'INCOME')]) {
    expect(response.status).toBe(409);
    expect(errorOf(response).details).toEqual([{ path: 'name', message: 'มีหมวดตั้งต้นชื่อนี้แล้ว' }]);
  }
  expect((await create('เงินเดือน')).status).toBe(201);
});

test('rejects renaming onto another name in the same type', async () => {
  const snack = await find('ขนม');
  const response = await admin.api.patch(`${PATH}/${snack.id}`, { name: 'มื้อหลัก' });
  expect(response.status).toBe(409);
  const same = await admin.api.patch(`${PATH}/${snack.id}`, { name: 'ขนม' });
  expect(same.status).toBe(200);
});

test('allows reusing a deleted name', async () => {
  const snack = await find('ขนม');
  expect((await admin.api.delete(`${PATH}/${snack.id}`)).status).toBe(204);
  expect((await create('ขนม')).status).toBe(201);
});

test('cannot change type', async () => {
  const snack = await find('ขนม');
  const response = await admin.api.patch(`${PATH}/${snack.id}`, {
    name: 'ขนมหวาน',
    type: 'INCOME',
    costType: 'FIXED',
  });
  expect(response.status).toBe(200);
  expect(response.body).toEqual({
    id: snack.id,
    name: 'ขนมหวาน',
    type: 'EXPENSE',
    costType: 'FIXED',
  });
});

test('keeps costType when it is not sent and refuses one for income', async () => {
  const snack = await find('ขนม');
  const kept = await admin.api.patch(`${PATH}/${snack.id}`, { name: 'ขนม', costType: null });
  expect(kept.body).toMatchObject({ costType: 'FLEXIBLE' });

  const salary = await find('เงินเดือน', 'INCOME');
  const income = await admin.api.patch(`${PATH}/${salary.id}`, {
    name: 'เงินเดือน',
    costType: 'FIXED',
  });
  expect(income.status).toBe(400);
  expect(errorOf(income).details).toEqual([
    { path: 'costType', message: 'หมวดรายรับไม่มีกลุ่มค่าใช้จ่าย' },
  ]);
  const unchanged = await prisma.defaultCategory.findUniqueOrThrow({ where: { id: salary.id } });
  expect(unchanged.costType).toBeNull();
});

test('validates the name like user categories', async () => {
  for (const name of ['', '   ', 'x'.repeat(31)]) {
    expect((await create(name)).status).toBe(400);
  }
  const trimmed = await create('  ของสะสม  ');
  expect(trimmed.body).toMatchObject({ name: 'ของสะสม' });
  expect((await admin.api.post(PATH, { name: 'ค่าเช่า', type: 'EXPENSE' })).status).toBe(400);
});

test('soft deletes', async () => {
  const snack = await find('ขนม');
  expect((await admin.api.delete(`${PATH}/${snack.id}`)).status).toBe(204);
  expect((await list()).some((item) => item.id === snack.id)).toBe(false);
  const row = await prisma.defaultCategory.findUniqueOrThrow({ where: { id: snack.id } });
  expect(row.deletedAt).toBeInstanceOf(Date);

  expect((await admin.api.delete(`${PATH}/${snack.id}`)).status).toBe(404);
  const patch = await admin.api.patch(`${PATH}/${snack.id}`, { name: 'ขนม' });
  expect(patch.status).toBe(404);
  expect(errorOf(patch).message).toBe('ไม่พบหมวดตั้งต้นนี้');
  expect((await admin.api.delete(`${PATH}/not-a-uuid`)).status).toBe(400);
});

test('allows deleting every default of one type', async () => {
  const incomes = (await list()).filter((item) => item.type === 'INCOME');
  for (const income of incomes) {
    expect((await admin.api.delete(`${PATH}/${income.id}`)).status).toBe(204);
  }
  const fah = await signUpUser(app, 'fah@mail.com');
  const categories = z.array(categorySchema).parse((await fah.api.get('/categories')).body);
  expect(categories.filter((category) => category.type === 'INCOME')).toEqual([
    expect.objectContaining({ name: 'ไม่ระบุหมวด', isProtected: true }),
  ]);
});

test('only affects new sign-ups', async () => {
  const min = await signUpUser(app);
  const minBefore = (await min.api.get('/categories')).body as unknown;

  await admin.api.delete(`${PATH}/${(await find('ขนม')).id}`);
  await admin.api.patch(`${PATH}/${(await find('ที่พัก')).id}`, { name: 'ค่าเช่า' });

  expect((await min.api.get('/categories')).body).toEqual(minBefore);

  const fah = await signUpUser(app, 'fah@mail.com');
  const names = z
    .array(categorySchema)
    .parse((await fah.api.get('/categories')).body)
    .map((category) => category.name);
  expect(names).toHaveLength(21);
  expect(names).not.toContain('ขนม');
  expect(names).not.toContain('ที่พัก');
  expect(names).toContain('ค่าเช่า');
});

test('rejects the reserved name of the system category', async () => {
  // ผู้ใช้ทุกคนได้ "ไม่ระบุหมวด" จากโค้ดตอนสมัคร ถ้ามีในหมวดตั้งต้นด้วย การสมัครจะชน unique index
  for (const type of ['EXPENSE', 'INCOME'] as const) {
    const created = await create(' ไม่ระบุหมวด ', type);
    expect(created.status).toBe(409);
    expect(errorOf(created).details?.[0]?.path).toBe('name');
  }
  const snack = await find('ขนม');
  const renamed = await admin.api.patch(`${PATH}/${snack.id}`, { name: 'ไม่ระบุหมวด' });
  expect(renamed.status).toBe(409);

  expect((await signUpUser(app, 'fah@mail.com')).userId).toEqual(expect.any(String));
});
