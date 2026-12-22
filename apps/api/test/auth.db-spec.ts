import { createHash } from 'node:crypto';
import { Controller, type ExecutionContext, Get } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type ApiError,
  type AuthSession,
  authSessionSchema,
  authUserSchema,
} from '@expense/shared';
import { PrismaPg } from '@prisma/adapter-pg';
import { compare } from 'bcrypt';
import request from 'supertest';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { AccessTokenService } from '../src/auth/access-token.service';
import { JwtAuthGuard } from '../src/auth/jwt-auth.guard';
import { RefreshTokenCleanup } from '../src/auth/refresh-token-cleanup';
import { Roles } from '../src/common/auth-decorators';
import { PrismaClient } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, fromIp } from './support/app';
import { truncateAll } from './support/prisma';

@Controller('probe')
class ProbeController {
  @Roles('ADMIN')
  @Get('admin')
  admin() {
    return 'ok';
  }

  @Roles('USER')
  @Get('user')
  user() {
    return 'ok';
  }
}

const account = { name: 'มิน', email: 'min@mail.com', password: 'Secret1' };
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const ago = (milliseconds: number) => new Date(Date.now() - milliseconds);

let app: NestExpressApplication;
let prisma: PrismaService;
let ipCounter = 0;

beforeAll(async () => {
  app = await createTestApp([ProbeController]);
  prisma = app.get(PrismaService);
});
afterAll(() => app.close());
beforeEach(async () => {
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
});

/** แต่ละคำขอมาจากคนละ IP เพื่อไม่ให้ rate limit ปนกับเรื่องที่กำลังทดสอบ */
function post(path: string, body: object, ip?: string) {
  ipCounter += 1;
  const uniqueIp = `10.1.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  return request(app.getHttpServer())
    .post(path)
    .set(fromIp(ip ?? uniqueIp))
    .send(body);
}

const get = (path: string, accessToken?: string) => {
  const call = request(app.getHttpServer()).get(path);
  return accessToken ? call.set('authorization', `Bearer ${accessToken}`) : call;
};

const message = (response: request.Response) => (response.body as ApiError).message;

async function signUp(override: Partial<typeof account> = {}): Promise<AuthSession> {
  const response = await post('/auth/sign-up', { ...account, ...override });
  expect(response.status).toBe(201);
  return authSessionSchema.parse(response.body);
}

const login = (password = account.password, ip?: string) =>
  post('/auth/login', { email: account.email, password }, ip);
const refresh = (refreshToken: string) => post('/auth/refresh', { refreshToken });
const logout = (refreshToken: string) => post('/auth/logout', { refreshToken });

async function refreshed(refreshToken: string): Promise<AuthSession> {
  const response = await refresh(refreshToken);
  expect(response.status).toBe(200);
  return authSessionSchema.parse(response.body);
}

/** PrismaClient แยกอีกตัวที่จด SQL ทุกคำสั่งที่ส่งไป DB */
function createQueryLog() {
  const queries: string[] = [];
  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    log: [{ emit: 'event', level: 'query' }],
  });
  client.$on('query', (event) => queries.push(event.query));
  const accessTokens = app.get(AccessTokenService, { strict: false });
  return { accessTokens, prisma: client as unknown as PrismaService, queries };
}

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');
const updateUser = (data: Parameters<typeof prisma.user.update>[0]['data']) =>
  prisma.user.update({ where: { email: account.email }, data });
const rotatedAt = (token: string, revokedAt: Date) =>
  prisma.refreshToken.update({ where: { tokenHash: hashOf(token) }, data: { revokedAt } });

describe('sign-up', () => {
  test('logs in as an active USER even when the request asks for ADMIN', async () => {
    const response = await post('/auth/sign-up', { ...account, role: 'ADMIN' });
    expect(response.status).toBe(201);
    const session = authSessionSchema.strict().parse(response.body);
    expect(session.user).toMatchObject({ name: 'มิน', email: account.email, role: 'USER' });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: session.user.id } });
    expect(user).toMatchObject({ role: 'USER', status: 'ACTIVE' });
    expect(await compare(account.password, user.passwordHash)).toBe(true);
  });

  test('copies the 20 default categories and adds 2 protected ones', async () => {
    const { user } = await signUp();
    const categories = await prisma.category.findMany({ where: { userId: user.id } });
    expect(categories).toHaveLength(22);
    expect(categories.filter((category) => category.isProtected)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'ไม่ระบุหมวด', type: 'INCOME', costType: null }),
        expect.objectContaining({ name: 'ไม่ระบุหมวด', type: 'EXPENSE', costType: 'FLEXIBLE' }),
      ]),
    );
    expect(categories.find((category) => category.name === 'ขนม')).toMatchObject({
      costType: 'FLEXIBLE',
      sortOrder: 6,
      isProtected: false,
    });
  });

  test('does not copy a default category the admin deleted', async () => {
    await prisma.defaultCategory.updateMany({
      where: { name: 'ขนม' },
      data: { deletedAt: new Date() },
    });
    const { user } = await signUp();
    expect(await prisma.category.count({ where: { userId: user.id } })).toBe(21);
  });

  test('a used email is a 409 on the email field, ignoring letter case', async () => {
    await signUp();
    const response = await post('/auth/sign-up', { ...account, email: 'MIN@mail.com' });
    expect(response.status).toBe(409);
    expect((response.body as ApiError).details).toEqual([
      { path: 'email', message: 'อีเมลนี้ถูกใช้แล้ว' },
    ]);
  });

  test('two requests at the same time create one account', async () => {
    const responses = await Promise.all([1, 2, 3].map(() => post('/auth/sign-up', account)));
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.category.count()).toBe(22);
  });
});

describe('login', () => {
  test('returns a session', async () => {
    const { user } = await signUp();
    const response = await post('/auth/login', { ...account, email: ' Min@Mail.com ' });
    expect(response.status).toBe(200);
    expect(authSessionSchema.strict().parse(response.body).user).toEqual(user);
  });

  test('wrong password and unknown email look the same', async () => {
    await signUp();
    const wrong = await login('Wrong1');
    const unknown = await post('/auth/login', { email: 'no@mail.com', password: 'Wrong1' });
    expect([wrong.status, unknown.status]).toEqual([401, 401]);
    expect(message(wrong)).toBe('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
    expect(message(unknown)).toBe(message(wrong));
  });

  // bcrypt ตัดที่ 72 byte ถ้าไม่เช็ค รหัสผ่านที่ต่อท้ายเกินมาจะผ่าน
  test('extra characters after 72 bytes do not match', async () => {
    const password = `A1${'a'.repeat(70)}`;
    await signUp({ password });
    expect((await login(`${password}x`)).status).toBe(401);
    expect((await login(password)).status).toBe(200);
  });

  describe('lock after 5 wrong passwords in a row', () => {
    const failTimes = async (count: number) => {
      for (let index = 0; index < count; index++) await login('Wrong1');
    };

    test('the correct password is refused for 15 minutes and the time left is shown', async () => {
      await signUp();
      await failTimes(4);
      const fifth = await login('Wrong1');
      expect(fifth.status).toBe(423);
      const response = await login();
      expect(response.status).toBe(423);
      expect(message(response)).toMatch(/^ล็อกชั่วคราว ลองใหม่ได้ใน 1[45]:\d\d นาที$/);
    });

    test('a successful login resets the count', async () => {
      await signUp();
      await failTimes(4);
      expect((await login()).status).toBe(200);
      await failTimes(4);
      expect((await login()).status).toBe(200);
    });

    test('after the lock expires the count starts from zero', async () => {
      await signUp();
      await updateUser({ failedLoginCount: 5, lockedUntil: ago(SECOND) });
      expect((await login('Wrong1')).status).toBe(401);
      expect((await login()).status).toBe(200);
    });

    test('guessing in parallel does not get more than 5 tries', async () => {
      await signUp();
      const guesses = await Promise.all(Array.from({ length: 8 }, () => login('Wrong1')));
      const refused = guesses.filter((response) => response.status === 401);
      expect(refused).toHaveLength(4);
      expect((await login()).status).toBe(423);
    });
  });

  test('the account lock and the IP rate limit count separately', async () => {
    await signUp();
    const sameIp = '203.0.113.50';
    const statuses: number[] = [];
    for (let index = 0; index < 11; index++) {
      statuses.push((await login('Wrong1', sameIp)).status);
    }
    // ครั้งที่ 5 ล็อกบัญชี แต่ IP ยังไม่ครบ 10 จนถึงครั้งที่ 11
    expect(statuses).toEqual([401, 401, 401, 401, 423, 423, 423, 423, 423, 423, 429]);

    // IP ที่ถูกจำกัดไม่ทำให้บัญชีอื่นถูกล็อก และบัญชีที่ล็อกไม่ทำให้ IP อื่นถูกจำกัด
    const other = { ...account, email: 'other@mail.com' };
    await signUp(other);
    expect((await post('/auth/login', other, sameIp)).status).toBe(429);
    expect((await post('/auth/login', other, '203.0.113.51')).status).toBe(200);
    expect((await login(account.password, '203.0.113.51')).status).toBe(423);
  });

  test('a suspended account is told so only with the correct password', async () => {
    await signUp();
    await updateUser({ status: 'SUSPENDED' });
    const correct = await login();
    expect(correct.status).toBe(403);
    expect(message(correct)).toBe('บัญชีของคุณถูกระงับ กรุณาติดต่อผู้ดูแลระบบ');
    expect((await login('Wrong1')).status).toBe(401);
  });
});

describe('refresh', () => {
  test('rotates the token and extends it to 7 days from now', async () => {
    const { refreshToken, user } = await signUp();
    const next = await refreshed(refreshToken);
    expect(next.refreshToken).not.toBe(refreshToken);
    expect(next.user).toEqual(user);
    const row = await prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashOf(next.refreshToken) },
    });
    const days = (row.expiresAt.getTime() - Date.now()) / (24 * 60 * MINUTE);
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThanOrEqual(7);
  });

  test('the next token cannot be computed without the server secret', async () => {
    const { refreshToken } = await signUp();
    const { refreshToken: next } = await refreshed(refreshToken);
    const [sessionId] = refreshToken.split('.');
    expect(next).not.toBe(
      `${sessionId}.${createHash('sha256').update(refreshToken).digest('base64url')}`,
    );
    expect(next.split('.')[1]).toHaveLength(43);
  });

  test('the database stores only the hash', async () => {
    const { refreshToken } = await signUp();
    const rows = await prisma.refreshToken.findMany();
    expect(rows.map((row) => row.tokenHash)).toEqual([hashOf(refreshToken)]);
  });

  test('two tabs refreshing at the same time both stay logged in', async () => {
    const { refreshToken } = await signUp();
    const sessions = await Promise.all([refreshed(refreshToken), refreshed(refreshToken)]);
    for (const session of sessions) await refreshed(session.refreshToken);
  });

  test('using the old token again within 30 seconds gives the same next token', async () => {
    const { refreshToken } = await signUp();
    const first = await refreshed(refreshToken);
    const rows = await prisma.refreshToken.findMany({ orderBy: { id: 'asc' } });
    const second = await refreshed(refreshToken);
    expect(second.refreshToken).toBe(first.refreshToken);
    // ไม่สร้างแถวใหม่ ไม่เลื่อน revokedAt และไม่ต่ออายุ
    expect(await prisma.refreshToken.findMany({ orderBy: { id: 'asc' } })).toEqual(rows);
  });

  test('the old token is refused when its next token is gone, and nothing is created', async () => {
    const { refreshToken } = await signUp();
    const { refreshToken: next } = await refreshed(refreshToken);
    await prisma.refreshToken.delete({ where: { tokenHash: hashOf(next) } });
    const rows = await prisma.refreshToken.findMany();
    expect((await refresh(refreshToken)).status).toBe(401);
    expect(await prisma.refreshToken.findMany()).toEqual(rows);
  });

  test('the old token leads to the newest one when that was rotated too', async () => {
    const { refreshToken } = await signUp();
    const { refreshToken: second } = await refreshed(refreshToken);
    const { refreshToken: third } = await refreshed(second);
    expect((await refreshed(refreshToken)).refreshToken).toBe(third);
  });

  test('a thief who used the grace period is caught when the owner comes back', async () => {
    const { refreshToken } = await signUp();
    await refreshed(refreshToken);
    const thief = await refreshed(refreshToken);
    const { refreshToken: thiefNext, accessToken } = await refreshed(thief.refreshToken);
    await rotatedAt(thief.refreshToken, ago(31 * SECOND));
    // เจ้าของถือใบเดียวกับที่ขโมยหมุนไปแล้ว
    expect((await refresh(thief.refreshToken)).status).toBe(401);
    expect((await refresh(thiefNext)).status).toBe(401);
    expect((await get('/auth/me', accessToken)).status).toBe(401);
  });

  test('the first token of a login stays in the database as long as the login is used', async () => {
    const { refreshToken } = await signUp();
    const { refreshToken: next } = await refreshed(refreshToken);
    const expiry = async (token: string) =>
      (await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashOf(token) } }))
        .expiresAt;
    expect(await expiry(refreshToken)).toEqual(await expiry(next));
  });

  test('using the old token within 30 seconds does not restart the 30 seconds', async () => {
    const { refreshToken } = await signUp();
    await refreshed(refreshToken);
    const rotated = ago(20 * SECOND);
    await rotatedAt(refreshToken, rotated);
    await refreshed(refreshToken);
    const row = await prisma.refreshToken.findUniqueOrThrow({
      where: { tokenHash: hashOf(refreshToken) },
    });
    expect(row.revokedAt).toEqual(rotated);
  });

  test('using the old token after 30 seconds logs out every device', async () => {
    const { refreshToken } = await signUp();
    const current = await refreshed(refreshToken);
    const otherDevice = authSessionSchema.parse((await login()).body);
    await rotatedAt(refreshToken, ago(31 * SECOND));

    expect((await refresh(refreshToken)).status).toBe(401);
    expect((await refresh(current.refreshToken)).status).toBe(401);
    expect((await refresh(otherDevice.refreshToken)).status).toBe(401);
  });

  test('unknown and expired tokens are refused without logging out other devices', async () => {
    const { refreshToken } = await signUp();
    const other = authSessionSchema.parse((await login()).body);
    await prisma.refreshToken.update({
      where: { tokenHash: hashOf(refreshToken) },
      data: { expiresAt: ago(SECOND) },
    });
    expect((await refresh(refreshToken)).status).toBe(401);
    expect((await refresh('unknown')).status).toBe(401);
    await refreshed(other.refreshToken);
  });

  test('a suspended account cannot refresh', async () => {
    const { refreshToken } = await signUp();
    await updateUser({ status: 'SUSPENDED' });
    expect((await refresh(refreshToken)).status).toBe(401);
  });
});

describe('logout', () => {
  test('ends this device only', async () => {
    const { refreshToken } = await signUp();
    const other = authSessionSchema.parse((await login()).body);
    expect((await logout(refreshToken)).status).toBe(204);
    expect((await refresh(refreshToken)).status).toBe(401);
    expect((await get('/auth/me', other.accessToken)).status).toBe(200);
    await refreshed(other.refreshToken);
  });

  test('the access token is refused on the next request', async () => {
    const { accessToken, refreshToken } = await signUp();
    expect((await get('/auth/me', accessToken)).status).toBe(200);
    await logout(refreshToken);
    expect((await get('/auth/me', accessToken)).status).toBe(401);
  });

  test('access tokens issued before a rotation are refused too', async () => {
    const before = await signUp();
    const after = await refreshed(before.refreshToken);
    expect((await get('/auth/me', before.accessToken)).status).toBe(200);
    await logout(after.refreshToken);
    expect((await get('/auth/me', before.accessToken)).status).toBe(401);
    expect((await get('/auth/me', after.accessToken)).status).toBe(401);
  });

  test('a tab still holding the previous token cannot log back in', async () => {
    const { refreshToken: previous } = await signUp();
    const { refreshToken: current } = await refreshed(previous);
    await logout(current);
    expect((await refresh(previous)).status).toBe(401);
  });

  test('the same holds after several rotations', async () => {
    const { refreshToken: first } = await signUp();
    const { refreshToken: previous } = await refreshed(first);
    const { refreshToken: current } = await refreshed(previous);
    await logout(current);
    const count = await prisma.refreshToken.count();
    expect((await refresh(previous)).status).toBe(401);
    expect(await prisma.refreshToken.count()).toBe(count);
  });

  // refresh สำเร็จใน DB แล้วแต่คำตอบยังไม่ถึงเบราว์เซอร์ logout จึงส่งใบเก่ามา
  test('also ends a session whose refresh response is still on the way', async () => {
    const { refreshToken: previous } = await signUp();
    const { refreshToken: middle } = await refreshed(previous);
    const { refreshToken: current } = await refreshed(middle);
    await logout(middle);
    expect((await refresh(current)).status).toBe(401);
  });

  test('is safe to repeat', async () => {
    const { refreshToken } = await signUp();
    await logout(refreshToken);
    expect((await logout(refreshToken)).status).toBe(204);
  });
});

describe('protected routes', () => {
  test('returns the current user', async () => {
    const { accessToken, user } = await signUp();
    const response = await get('/auth/me', accessToken);
    expect(authUserSchema.strict().parse(response.body)).toEqual(user);
  });

  test('a missing, broken or foreign token is a 401', async () => {
    const { user } = await signUp();
    const foreign = new JwtService({ secret: 'x'.repeat(32) }).sign({ sub: user.id, sid: user.id });
    const unsigned = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: user.id }),
    ).toString('base64url')}.`;
    for (const token of [undefined, 'broken', foreign, unsigned]) {
      expect((await get('/auth/me', token)).status).toBe(401);
    }
  });

  test('the access token lasts 15 minutes', async () => {
    const { accessToken, accessTokenExpiresAt, user } = await signUp();
    const { iat, exp } = new JwtService().decode<{ iat: number; exp: number }>(accessToken);
    expect(exp - iat).toBe(15 * 60);
    expect(new Date(accessTokenExpiresAt).getTime()).toBe(exp * SECOND);

    const jwt = app.get(JwtService, { strict: false });
    const { sid } = jwt.decode<{ sid: string }>(accessToken);
    const sign = (expiresIn: number) => jwt.signAsync({ sub: user.id, sid }, { expiresIn });
    expect((await get('/auth/me', await sign(60))).status).toBe(200);
    const expired = await sign(-1);
    expect((await get('/auth/me', expired)).status).toBe(401);
  });

  test('a token of one user cannot point at the login of another', async () => {
    const { user } = await signUp();
    const other = await signUp({ email: 'other@mail.com' });
    const jwt = app.get(JwtService, { strict: false });
    const { sid } = jwt.decode<{ sid: string }>(other.accessToken);
    const mixed = await jwt.signAsync({ sub: user.id, sid }, { expiresIn: 60 });
    expect((await get('/auth/me', mixed)).status).toBe(401);
  });

  test('a suspended account is refused on the next request', async () => {
    const { accessToken } = await signUp();
    await updateUser({ status: 'SUSPENDED' });
    expect((await get('/auth/me', accessToken)).status).toBe(401);
  });

  test('checking the account and the login takes one query', async () => {
    const { accessToken } = await signUp();
    const { accessTokens, prisma: guarded, queries } = createQueryLog();
    const guard = new JwtAuthGuard(new Reflector(), accessTokens, guarded);
    const headers = { authorization: `Bearer ${accessToken}` };
    const context = {
      getHandler: () => () => undefined,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => ({ headers }) }),
    };
    expect(await guard.canActivate(context as unknown as ExecutionContext)).toBe(true);
    await guarded.$disconnect();
    expect(queries).toHaveLength(1);
  });

  test('the wrong role is a 403', async () => {
    const { accessToken } = await signUp();
    expect((await get('/probe/user', accessToken)).status).toBe(200);
    expect((await get('/probe/admin', accessToken)).status).toBe(403);
    await updateUser({ role: 'ADMIN' });
    expect((await get('/probe/admin', accessToken)).status).toBe(200);
    expect((await get('/probe/user', accessToken)).status).toBe(403);
  });
});

test('the nightly job deletes only expired tokens', async () => {
  const { refreshToken } = await signUp();
  const { refreshToken: current } = await refreshed(refreshToken);
  const expired = authSessionSchema.parse((await login()).body);
  await prisma.refreshToken.update({
    where: { tokenHash: hashOf(expired.refreshToken) },
    data: { expiresAt: ago(SECOND) },
  });

  await app.get(RefreshTokenCleanup).deleteExpired();

  // แถวที่ถูกหมุนแล้วแต่ยังไม่หมดอายุต้องอยู่ ไม่งั้นจับการใช้ซ้ำไม่ได้
  const hashes = (await prisma.refreshToken.findMany()).map((row) => row.tokenHash).sort();
  expect(hashes).toEqual([hashOf(refreshToken), hashOf(current)].sort());
});

test('Swagger documents every auth body', async () => {
  const response = await get('/docs-json');
  const { paths } = response.body as {
    paths: Record<
      string,
      { post: { requestBody: { content: Record<string, { schema: { required: string[] } }> } } }
    >;
  };
  const required = (path: string) =>
    paths[path]?.post.requestBody.content['application/json']?.schema.required;
  expect(required('/auth/sign-up')).toEqual(['name', 'email', 'password']);
  expect(required('/auth/login')).toEqual(['email', 'password']);
  expect(required('/auth/refresh')).toEqual(['refreshToken']);
  expect(required('/auth/logout')).toEqual(['refreshToken']);
});
