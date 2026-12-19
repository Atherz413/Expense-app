import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  type ApiError,
  type Category,
  categorySchema,
  categoryUsageSchema,
  todayInBangkok,
  type TransactionType,
} from '@expense/shared';
import type { Response } from 'supertest';
import { z } from 'zod';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { PrismaService } from '../src/prisma/prisma.service';
import { type Account, loginAdmin, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { truncateAll } from './support/prisma';
import { createRecords } from './support/records';

let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;
let records: ReturnType<typeof createRecords>;

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
});
afterAll(() => app.close());
beforeEach(async () => {
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
  records = createRecords(prisma, user.userId);
});

const parseList = (response: Response) => {
  expect(response.status).toBe(200);
  return z.array(categorySchema.strict()).parse(response.body);
};
const list = async (account = user) => parseList(await account.api.get('/categories'));
const errorOf = (response: Response) => response.body as ApiError;

async function find(name: string, type: TransactionType = 'EXPENSE', account = user) {
  const category = (await list(account)).find((item) => item.name === name && item.type === type);
  if (!category) throw new Error(`no category ${name}`);
  return category;
}
const uncategorized = (type: TransactionType = 'EXPENSE') => find('ไม่ระบุหมวด', type);

const create = (name: string, type: TransactionType = 'EXPENSE') =>
  user.api.post('/categories', { name, type, ...(type === 'EXPENSE' && { costType: 'FLEXIBLE' }) });

describe('list', () => {
  test('a new user has 22 categories in the original order', async () => {
    const categories = await list();
    expect(categories).toHaveLength(22);
    const expenses = categories.filter((category) => category.type === 'EXPENSE');
    expect(expenses[0]?.name).toBe('ที่พัก');
  });

  test('uncategorized stays last after adding a category, without changing its sortOrder', async () => {
    const { id } = await uncategorized();
    const before = await prisma.category.findUniqueOrThrow({ where: { id } });
    expect((await create('ของสะสม')).status).toBe(201);

    const names = (await list()).filter((item) => item.type === 'EXPENSE').map((item) => item.name);
    expect(names.slice(-2)).toEqual(['ของสะสม', 'ไม่ระบุหมวด']);
    const after = await prisma.category.findUniqueOrThrow({ where: { id } });
    expect(after.sortOrder).toBe(before.sortOrder);
  });
});

describe('names', () => {
  test.each([' subscription ', 'SUBSCRIPTION', 'ไม่ระบุหมวด'])('%j is taken', async (name) => {
    const response = await create(name);
    expect(response.status).toBe(409);
    const message = 'มีหมวดชื่อนี้แล้ว';
    expect(errorOf(response)).toMatchObject({ message, details: [{ path: 'name', message }] });
  });

  test('the same name is allowed in the other type', async () => {
    expect((await create('ขนม', 'INCOME')).status).toBe(201);
  });

  test('a deleted name can be used again', async () => {
    await user.api.delete(`/categories/${(await find('ขนม')).id}`).expect(204);
    expect((await create('ขนม')).status).toBe(201);
  });

  // ILIKE ถือว่า % และ _ แทนตัวอักษรใดก็ได้
  test('% and _ are ordinary characters', async () => {
    expect((await create('ลด 50 บาท')).status).toBe(201);
    expect((await create('ลด 50%')).status).toBe(201);
    expect((await create('ลด 50____')).status).toBe(201);
  });

  test('two requests at once create only one', async () => {
    const responses = await Promise.all([create('ของสะสม'), create('ของสะสม')]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  });
});

describe('update', () => {
  const update = (category: Category, body: object) =>
    user.api.patch(`/categories/${category.id}`, body);

  test('changes the name and cost type but never the type', async () => {
    const category = await find('ขนม');
    const response = await update(category, { name: 'ของหวาน', costType: 'FIXED', type: 'INCOME' });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ...category, name: 'ของหวาน', costType: 'FIXED' });
  });

  test('can change only the letter case of its own name', async () => {
    const category = await find('Subscription');
    expect((await update(category, { name: 'subscription' })).status).toBe(200);
    const uppercaseId = { ...category, id: category.id.toUpperCase() };
    expect((await update(uppercaseId, { name: 'SUBSCRIPTION' })).status).toBe(200);
  });

  test('cannot take the name of another category', async () => {
    expect((await update(await find('ขนม'), { name: 'มื้อหลัก' })).status).toBe(409);
  });

  test('an income category cannot get a cost type', async () => {
    const response = await update(await find('โบนัส', 'INCOME'), {
      name: 'โบนัส',
      costType: 'FIXED',
    });
    expect(response.status).toBe(400);
    expect(errorOf(response).details?.[0]?.path).toBe('costType');
  });

  test('uncategorized can be neither changed nor deleted', async () => {
    const category = await uncategorized();
    const responses = [
      await update(category, { name: 'อื่น' }),
      await user.api.delete(`/categories/${category.id}`),
    ];
    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(errorOf(response).message).toBe('หมวดนี้แก้ไขหรือลบไม่ได้');
    }
  });
});

describe('access', () => {
  test('the category of someone else looks like one that does not exist', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    const { id } = await find('ขนม', 'EXPENSE', other);
    for (const target of [id, randomUUID()]) {
      const responses = [
        await user.api.patch(`/categories/${target}`, { name: 'x' }),
        await user.api.get(`/categories/${target}/usage`),
        await user.api.delete(`/categories/${target}`),
      ];
      for (const response of responses) {
        expect(response.status).toBe(404);
        expect(errorOf(response).message).toBe('ไม่พบหมวดนี้');
      }
    }
    expect((await find('ขนม', 'EXPENSE', other)).id).toBe(id);
  });

  test('an admin gets 403 and a malformed id gets 400', async () => {
    const admin = await loginAdmin(app);
    expect((await admin.api.get('/categories')).status).toBe(403);
    expect((await user.api.delete('/categories/abc')).status).toBe(400);
  });
});

describe('delete', () => {
  const remove = (category: Category, moveToId?: string) =>
    user.api.delete(`/categories/${category.id}${moveToId ? `?moveToId=${moveToId}` : ''}`);

  async function fill(category: Category) {
    const transaction = await records.transaction(category.id);
    const deleted = await records.transaction(category.id, { deletedAt: new Date() });
    const item = await records.recurringItem(category.id);
    const deletedItem = await records.recurringItem(category.id, { deletedAt: new Date() });
    const deletedReceipt = await records.receipt({
      aiCategoryId: category.id,
      deletedAt: new Date(),
    });
    const pending = await records.receipt({ aiCategoryId: category.id });
    const confirmed = await records.receipt({ aiCategoryId: category.id, status: 'CONFIRMED' });
    return async () => ({
      transaction: (await prisma.transaction.findUniqueOrThrow({ where: { id: transaction.id } }))
        .categoryId,
      deleted: (await prisma.transaction.findUniqueOrThrow({ where: { id: deleted.id } }))
        .categoryId,
      item: (await prisma.recurringItem.findUniqueOrThrow({ where: { id: item.id } })).categoryId,
      deletedItem: (await prisma.recurringItem.findUniqueOrThrow({ where: { id: deletedItem.id } }))
        .categoryId,
      deletedReceipt: (await prisma.receipt.findUniqueOrThrow({ where: { id: deletedReceipt.id } }))
        .aiCategoryId,
      pending: (await prisma.receipt.findUniqueOrThrow({ where: { id: pending.id } })).aiCategoryId,
      confirmed: (await prisma.receipt.findUniqueOrThrow({ where: { id: confirmed.id } }))
        .aiCategoryId,
    });
  }

  test('moves everything that is still active to the chosen category', async () => {
    const [snack, meal] = [await find('ขนม'), await find('มื้อหลัก')];
    const categoriesOf = await fill(snack);
    const usage = await user.api.get(`/categories/${snack.id}/usage`);
    expect(categoryUsageSchema.parse(usage.body)).toEqual({
      transactionCount: 1,
      recurringItemCount: 1,
    });

    expect((await remove(snack, meal.id)).status).toBe(204);
    expect(await categoriesOf()).toEqual({
      transaction: meal.id,
      deleted: snack.id,
      item: meal.id,
      deletedItem: snack.id,
      deletedReceipt: snack.id,
      pending: meal.id,
      confirmed: snack.id,
    });
    expect((await list()).some((category) => category.id === snack.id)).toBe(false);
    expect((await remove(snack)).status).toBe(404);
  });

  test.each(['not sent', 'sent'])(
    'uncategorized as the destination (%s) clears the guess of the AI',
    async (mode) => {
      const [snack, fallback] = [await find('ขนม'), await uncategorized()];
      const categoriesOf = await fill(snack);
      expect((await remove(snack, mode === 'sent' ? fallback.id : undefined)).status).toBe(204);
      expect(await categoriesOf()).toMatchObject({
        transaction: fallback.id,
        item: fallback.id,
        pending: null,
      });
    },
  );

  test('a wrong destination changes nothing', async () => {
    const snack = await find('ขนม');
    const categoriesOf = await fill(snack);
    const before = await categoriesOf();
    const other = await signUpUser(app, 'other@mail.com');
    const deleted = await find('บันเทิง');
    await remove(deleted).expect(204);

    const destinations = {
      self: snack.id,
      selfInUppercase: snack.id.toUpperCase(),
      otherType: (await find('โบนัส', 'INCOME')).id,
      someoneElse: (await find('มื้อหลัก', 'EXPENSE', other)).id,
      deleted: deleted.id,
    };
    for (const destination of Object.values(destinations)) {
      const response = await remove(snack, destination);
      expect(response.status).toBe(400);
      expect(errorOf(response).details?.[0]?.path).toBe('moveToId');
    }
    expect(await categoriesOf()).toEqual(before);
    expect((await find('ขนม')).id).toBe(snack.id);
  });
});

describe('frequent', () => {
  const frequent = async (type: TransactionType = 'EXPENSE') =>
    parseList(await user.api.get(`/categories/frequent?type=${type}`)).map((item) => item.name);
  const record = async (name: string, times: number, daysAgo = 0, deletedAt?: Date) => {
    const { id } = await find(name);
    const date = new Date(addDays(todayInBangkok(), -daysAgo));
    for (let i = 0; i < times; i += 1) await records.transaction(id, { date, deletedAt });
  };

  test('a new user gets the first 5 in the original order', async () => {
    const first = (type: TransactionType, items: Category[]) =>
      items.filter((item) => item.type === type && !item.isProtected).map((item) => item.name);
    const all = await list();
    expect(await frequent()).toEqual(first('EXPENSE', all).slice(0, 5));
    expect(await frequent('INCOME')).toEqual(first('INCOME', all).slice(0, 5));
  });

  test('most used first, ties and the rest in the original order', async () => {
    await record('เดินทาง', 2);
    await record('ขนม', 1);
    await record('มื้อหลัก', 1);
    expect(await frequent()).toEqual(['เดินทาง', 'มื้อหลัก', 'ขนม', 'ที่พัก', 'ค่าน้ำค่าไฟ']);
  });

  test('counts the last 30 days including today', async () => {
    await record('ขนม', 1, 29);
    await record('เดินทาง', 5, 30);
    expect((await frequent())[0]).toBe('ขนม');
    expect(await frequent()).not.toContain('เดินทาง');
  });

  test('ignores deleted transactions and uncategorized', async () => {
    await record('เดินทาง', 5, 0, new Date());
    await record('ไม่ระบุหมวด', 5);
    const names = await frequent();
    expect(names).not.toContain('เดินทาง');
    expect(names).not.toContain('ไม่ระบุหมวด');
  });
});
