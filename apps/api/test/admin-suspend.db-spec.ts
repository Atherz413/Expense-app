import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type AdminUser,
  adminUserSchema,
  type AuthSession,
  authSessionSchema,
} from '@expense/shared';
import request, { type Response } from 'supertest';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { lockUser } from '../src/prisma/lock-user';
import { PrismaService } from '../src/prisma/prisma.service';
import { RecurringCron } from '../src/recurring/recurring-cron';
import { type Account, loginAdmin, signUpUser } from './support/account';
import { createTestApp, fromIp } from './support/app';
import { freezeDate, unfreezeDate } from './support/clock';
import { untilSomeoneWaits } from './support/locks';
import { truncateAll } from './support/prisma';
import { createRecords } from './support/records';

const PASSWORD = 'Secret1';
const SUSPENDED_MESSAGE = 'บัญชีของคุณถูกระงับ กรุณาติดต่อผู้ดูแลระบบ';

let app: NestExpressApplication;
let prisma: PrismaService;
let admin: Account;
let min: Account;
let ipCounter = 0;

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
});
afterAll(() => app.close());
beforeEach(async () => {
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  admin = await loginAdmin(app);
  min = await signUpUser(app);
});
afterEach(() => unfreezeDate());

/** คำขอแบบไม่มี token แต่ละครั้งมาจากคนละ IP ไม่ให้ rate limit ของ login ปนเข้ามา */
function post(path: string, body: object): Promise<Response> {
  ipCounter += 1;
  const ip = `10.150.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  return request(app.getHttpServer())
    .post(path)
    .set(fromIp(ip))
    .send(body)
    .then((response) => response);
}
const login = () => post('/auth/login', { email: 'min@mail.com', password: PASSWORD });
const refresh = (refreshToken: string) => post('/auth/refresh', { refreshToken });
const me = (accessToken: string) =>
  request(app.getHttpServer())
    .get('/auth/me')
    .set('authorization', `Bearer ${accessToken}`)
    .then((response) => response);

async function session(): Promise<AuthSession> {
  const response = await login();
  expect(response.status).toBe(200);
  return authSessionSchema.parse(response.body);
}

const suspend = (id = min.userId) =>
  admin.api.post(`/admin/users/${id}/suspend`).then((response) => response);
const activate = (id = min.userId) =>
  admin.api.post(`/admin/users/${id}/activate`).then((response) => response);

function parseUser(response: Response): AdminUser {
  expect(response.status).toBe(200);
  return adminUserSchema.strict().parse(response.body);
}
const tokensOfMin = () => prisma.refreshToken.count({ where: { userId: min.userId } });

/** สอง session ใช้ต่อไม่ได้ทั้ง access และ refresh */
async function expectUnusable({ accessToken, refreshToken }: AuthSession) {
  expect((await me(accessToken)).status).toBe(401);
  expect((await refresh(refreshToken)).status).toBe(401);
}

/**
 * ถือ lock แถว User ของมินไว้ ยิงคำขอแรก รอให้ไปรอ lock แล้วจึงยิงคำขอที่สอง
 * รอจนทั้ง 2 คำขอรอ lock จริง (login ตรวจ bcrypt ก่อนถึง lock) แล้วปล่อย → Postgres ให้ lock ตามลำดับที่รอ
 */
async function race(
  first: () => Promise<Response>,
  second: () => Promise<Response>,
): Promise<[Response, Response]> {
  let firstResponse: Promise<Response> | undefined;
  let secondResponse: Promise<Response> | undefined;
  await prisma.$transaction(
    async (tx) => {
      await lockUser(tx, min.userId);
      firstResponse = first();
      await untilSomeoneWaits(prisma, 1);
      secondResponse = second();
      await untilSomeoneWaits(prisma, 2);
    },
    { timeout: 15_000 },
  );
  return [await firstResponse!, await secondResponse!];
}

describe('suspend', () => {
  test('revokes every session', async () => {
    const phone = await session();
    const laptop = await session();
    const suspended = parseUser(await suspend());
    expect(suspended).toMatchObject({ id: min.userId, status: 'SUSPENDED', role: 'USER' });
    expect(await tokensOfMin()).toBe(0);

    await expectUnusable(phone);
    await expectUnusable(laptop);
    const again = await login();
    expect(again.status).toBe(403);
    expect(again.body).toMatchObject({ message: SUSPENDED_MESSAGE });
  });

  test('the old access token is refused right after suspension', async () => {
    const { accessToken } = await session();
    expect((await me(accessToken)).status).toBe(200);
    await suspend();
    expect((await me(accessToken)).status).toBe(401);
    expect((await min.api.get('/categories')).status).toBe(401);
  });

  test('suspend then login: login is refused', async () => {
    const [suspended, loggedIn] = await race(suspend, login);
    expect(parseUser(suspended).status).toBe('SUSPENDED');
    expect(loggedIn.status).toBe(403);
    expect(loggedIn.body).not.toHaveProperty('accessToken');
    expect(loggedIn.body).not.toHaveProperty('refreshToken');
    expect(await tokensOfMin()).toBe(0);
  });

  test('login then suspend: the new token is revoked', async () => {
    const [loggedIn, suspended] = await race(login, suspend);
    expect(loggedIn.status).toBe(200);
    expect(parseUser(suspended).status).toBe('SUSPENDED');
    await expectUnusable(authSessionSchema.parse(loggedIn.body));
    expect(await tokensOfMin()).toBe(0);
  });

  test('suspend then refresh: refresh is refused', async () => {
    const { refreshToken } = await session();
    const [suspended, refreshed] = await race(suspend, () => refresh(refreshToken));
    expect(parseUser(suspended).status).toBe('SUSPENDED');
    expect(refreshed.status).toBe(401);
    expect(await tokensOfMin()).toBe(0);
  });

  test('refresh then suspend: the rotated token is revoked', async () => {
    const { refreshToken } = await session();
    const [refreshed, suspended] = await race(() => refresh(refreshToken), suspend);
    expect(refreshed.status).toBe(200);
    expect(parseUser(suspended).status).toBe('SUSPENDED');
    await expectUnusable(authSessionSchema.parse(refreshed.body));
    expect(await tokensOfMin()).toBe(0);
  });

  test('is idempotent', async () => {
    expect(parseUser(await suspend()).status).toBe('SUSPENDED');
    expect(parseUser(await suspend()).status).toBe('SUSPENDED');
  });

  test('two suspensions at the same time both succeed', async () => {
    await session();
    const both = await race(suspend, suspend);
    for (const response of both) expect(parseUser(response).status).toBe('SUSPENDED');
    expect(await tokensOfMin()).toBe(0);
  });

  test('suspend racing activate: the later request wins, no token left', async () => {
    await session();
    const [suspended, activated] = await race(suspend, activate);
    expect(parseUser(suspended).status).toBe('SUSPENDED');
    expect(parseUser(activated).status).toBe('ACTIVE');
    expect(await tokensOfMin()).toBe(0);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: min.userId } })).status).toBe(
      'ACTIVE',
    );
  });

  test('cannot touch an ADMIN', async () => {
    const self = await suspend(admin.userId);
    expect(self.status).toBe(403);
    expect(self.body).toMatchObject({ message: 'ระงับหรือเปิดบัญชีผู้ดูแลระบบไม่ได้' });
    expect((await activate(admin.userId)).status).toBe(403);

    const other = await prisma.user.create({
      data: { name: 'Admin 2', email: 'admin2@mail.com', passwordHash: 'x', role: 'ADMIN' },
    });
    expect((await suspend(other.id)).status).toBe(403);
    expect((await activate(other.id)).status).toBe(403);
    expect(await prisma.user.count({ where: { role: 'ADMIN', status: 'SUSPENDED' } })).toBe(0);

    const missing = await suspend('0193d7a0-0000-7000-8000-000000000999');
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ message: 'ไม่พบผู้ใช้นี้' });
    expect((await suspend('not-a-uuid')).status).toBe(400);
  });
});

describe('activate', () => {
  test('does not bring old tokens back', async () => {
    const old = await session();
    await suspend();
    const activated = parseUser(await activate());
    expect(activated.status).toBe('ACTIVE');
    await expectUnusable(old);
    expect(await tokensOfMin()).toBe(0);

    const fresh = await session();
    expect((await me(fresh.accessToken)).status).toBe(200);
  });

  test('is idempotent', async () => {
    expect(parseUser(await activate()).status).toBe('ACTIVE');
    const { accessToken } = await session();
    expect(parseUser(await activate()).status).toBe('ACTIVE');
    // เปิดบัญชีที่ใช้งานอยู่ไม่ลบ token
    expect((await me(accessToken)).status).toBe(200);
  });

  test('cron catches up after reactivation, not before', async () => {
    freezeDate('2026-12-20T03:00:00Z');
    const cron = app.get(RecurringCron);
    const category = await prisma.category.findFirstOrThrow({
      where: { userId: min.userId, name: 'Subscription' },
    });
    const records = createRecords(prisma, min.userId);
    const netflix = await records.recurringItem(category.id);
    const electricity = await records.recurringItem(category.id, {
      name: 'ค่าไฟ',
      amount: '1250.00',
      dueDay: 18,
      mode: 'REMIND',
    });
    await prisma.recurringOccurrence.createMany({
      data: [
        { recurringItemId: netflix.id, dueDate: new Date('2026-12-15') },
        { recurringItemId: electricity.id, dueDate: new Date('2026-12-18') },
      ],
    });
    const roundsOf = (recurringItemId: string) =>
      prisma.recurringOccurrence.findMany({
        where: { recurringItemId },
        orderBy: { dueDate: 'asc' },
        select: { dueDate: true, status: true, transactionId: true },
      });
    const snapshot = async () => [await roundsOf(netflix.id), await roundsOf(electricity.id)];

    await suspend();
    const before = await snapshot();
    await cron.run();
    expect(await snapshot()).toEqual(before);

    await activate();
    expect(await snapshot()).toEqual(before);

    await cron.run();
    const [netflixRounds, electricityRounds] = await snapshot();
    expect(netflixRounds?.map(({ dueDate, status }) => [dueDate.toISOString(), status])).toEqual([
      ['2026-12-15T00:00:00.000Z', 'PAID'],
      ['2027-01-15T00:00:00.000Z', 'UPCOMING'],
    ]);
    expect(
      electricityRounds?.map(({ dueDate, status }) => [dueDate.toISOString(), status]),
    ).toEqual([
      ['2026-12-18T00:00:00.000Z', 'OVERDUE'],
      ['2027-01-18T00:00:00.000Z', 'UPCOMING'],
    ]);
    const transaction = await prisma.transaction.findUniqueOrThrow({
      where: { id: netflixRounds?.[0]?.transactionId ?? '' },
    });
    expect(transaction.date.toISOString()).toBe('2026-12-15T00:00:00.000Z');
    expect(transaction.amount.toFixed(2)).toBe('419.00');
    expect(transaction.source).toBe('RECURRING');
  });
});
