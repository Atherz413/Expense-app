import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type ApiError, paymentChannelSchema } from '@expense/shared';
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

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
});
afterAll(() => app.close());
beforeEach(async () => {
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
});

async function list(account = user) {
  const response = await account.api.get('/payment-channels');
  expect(response.status).toBe(200);
  return z.array(paymentChannelSchema.strict()).parse(response.body);
}
async function create(name: string, account = user) {
  const response = await account.api.post('/payment-channels', { name });
  expect(response.status).toBe(201);
  return paymentChannelSchema.strict().parse(response.body);
}

test('a new user has none, and channels stay in the order they were added', async () => {
  expect(await list()).toEqual([]);
  const created = [await create('TrueMoney'), await create(' KBank '), await create('เงินสด')];
  expect(await list()).toEqual(created);
  expect(created[1]?.name).toBe('KBank');
});

describe('names', () => {
  const message = 'มีช่องทางชื่อนี้แล้ว';

  test('are unique regardless of letter case', async () => {
    const kbank = await create('KBank');
    const scb = await create('SCB');
    const responses = [
      await user.api.post('/payment-channels', { name: 'kbank' }),
      await user.api.patch(`/payment-channels/${scb.id}`, { name: 'KBANK' }),
    ];
    for (const response of responses) {
      expect(response.status).toBe(409);
      expect((response.body as ApiError).details).toEqual([{ path: 'name', message }]);
    }
    const renamed = await user.api.patch(`/payment-channels/${kbank.id}`, { name: 'kbank' });
    expect(renamed.body).toEqual({ id: kbank.id, name: 'kbank' });
  });

  test('can be used again after a delete and by another user', async () => {
    const { id } = await create('KBank');
    await user.api.delete(`/payment-channels/${id}`).expect(204);
    await create('KBank');
    await create('KBank', await signUpUser(app, 'other@mail.com'));
  });

  test('two requests at once create only one', async () => {
    const send = () => user.api.post('/payment-channels', { name: 'KBank' });
    const responses = await Promise.all([send(), send()]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
  });
});

test('deleting a channel keeps its transactions and recurring items without a channel', async () => {
  const { id } = await create('KBank');
  const other = await create('SCB');
  const category = await prisma.category.findFirstOrThrow({
    where: { userId: user.userId, name: 'ขนม' },
  });
  const records = createRecords(prisma, user.userId);
  const transaction = await records.transaction(category.id, { paymentChannelId: id });
  const untouched = await records.transaction(category.id, { paymentChannelId: other.id });
  const deleted = await records.transaction(category.id, {
    paymentChannelId: id,
    deletedAt: new Date(),
  });
  const item = await records.recurringItem(category.id, { paymentChannelId: id });

  await user.api.delete(`/payment-channels/${id}`).expect(204);

  const transactions = await prisma.transaction.findMany();
  const channelOf = (target: string) =>
    transactions.find((row) => row.id === target)?.paymentChannelId;
  expect(channelOf(transaction.id)).toBeNull();
  expect(channelOf(untouched.id)).toBe(other.id);
  expect(channelOf(deleted.id)).toBe(id);
  const savedItem = await prisma.recurringItem.findUniqueOrThrow({ where: { id: item.id } });
  expect(savedItem).toMatchObject({ paymentChannelId: null, deletedAt: null });
  expect(await list()).toEqual([other]);
});

test('the channel of someone else looks like one that does not exist', async () => {
  const other = await signUpUser(app, 'other@mail.com');
  const { id } = await create('KBank', other);
  for (const target of [id, randomUUID()]) {
    for (const response of [
      await user.api.patch(`/payment-channels/${target}`, { name: 'x' }),
      await user.api.delete(`/payment-channels/${target}`),
    ]) {
      expect(response.status).toBe(404);
      expect((response.body as ApiError).message).toBe('ไม่พบช่องทางนี้');
    }
  }
  expect(await list(other)).toHaveLength(1);
  expect((await (await loginAdmin(app)).api.get('/payment-channels')).status).toBe(403);
});
