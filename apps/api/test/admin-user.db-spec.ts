import type { NestExpressApplication } from '@nestjs/platform-express';
import { type AdminUser, adminUserSchema, paginatedSchema } from '@expense/shared';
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
  admin = await loginAdmin(app);
});

const pageSchema = paginatedSchema(adminUserSchema.strict());

async function list(query = '') {
  const response = await admin.api.get(`/admin/users${query}`);
  expect(response.status).toBe(200);
  return { page: pageSchema.parse(response.body), raw: JSON.stringify(response.body) };
}
const emails = (users: AdminUser[]) => users.map((user) => user.email);

/** สมัครแล้วตั้งเวลาสมัครเอง ให้ลำดับไม่ขึ้นกับความเร็วของ test */
async function signUpAt(email: string, createdAt: string, name?: string) {
  const account = await signUpUser(app, email);
  await prisma.user.update({
    where: { id: account.userId },
    data: { createdAt: new Date(createdAt), ...(name && { name }) },
  });
  return account;
}

test('returns only the allowed fields', async () => {
  const min = await signUpUser(app);
  await prisma.user.update({
    where: { id: min.userId },
    data: { lineUserId: 'U1234567890abcdef1234567890abcdef', lineLinkCode: '123456' },
  });
  const { createdAt } = await prisma.user.findUniqueOrThrow({ where: { id: min.userId } });
  const { page, raw } = await list(`?q=${encodeURIComponent('มิน')}`);
  expect(page.data).toEqual([
    {
      id: min.userId,
      name: 'มิน',
      email: 'min@mail.com',
      role: 'USER',
      status: 'ACTIVE',
      createdAt: createdAt.toISOString(),
      lineLinked: true,
    },
  ]);
  for (const secret of [
    'U1234567890abcdef',
    '123456',
    'passwordHash',
    '$2b$',
    'failedLoginCount',
  ]) {
    expect(raw).not.toContain(secret);
  }
});

test('includes the ADMIN row and reports LINE as not linked', async () => {
  const { page } = await list();
  expect(page.data).toEqual([
    expect.objectContaining({ email: 'admin@mail.com', role: 'ADMIN', lineLinked: false }),
  ]);
});

test('newest first', async () => {
  await signUpAt('a@mail.com', '2026-12-01T00:00:00Z');
  await signUpAt('c@mail.com', '2026-12-03T00:00:00Z');
  await signUpAt('b@mail.com', '2026-12-02T00:00:00Z');
  await prisma.user.updateMany({
    where: { role: 'ADMIN' },
    data: { createdAt: new Date('2026-11-01T00:00:00Z') },
  });
  expect(emails((await list()).page.data)).toEqual([
    'c@mail.com',
    'b@mail.com',
    'a@mail.com',
    'admin@mail.com',
  ]);
});

test('searches name or email, case-insensitive', async () => {
  await signUpAt('min@mail.com', '2026-12-01T00:00:00Z');
  await signUpAt('fah@mail.com', '2026-12-02T00:00:00Z', 'ฟ้า');
  await signUpAt('under_score@mail.com', '2026-12-03T00:00:00Z', 'Nut');

  // มีคำอยู่ตรงไหนก็ได้: "min@" อยู่ทั้งใน min@ และ admin@
  expect(emails((await list('?q=MIN%40')).page.data).sort()).toEqual([
    'admin@mail.com',
    'min@mail.com',
  ]);
  expect(emails((await list(`?q=${encodeURIComponent('ฟ้า')}`)).page.data)).toEqual([
    'fah@mail.com',
  ]);
  expect(emails((await list('?q=nUt')).page.data)).toEqual(['under_score@mail.com']);
  // % และ _ เป็นตัวอักษรธรรมดา ไม่ใช่ wildcard
  expect((await list('?q=%25')).page.total).toBe(0);
  expect(emails((await list('?q=_')).page.data)).toEqual(['under_score@mail.com']);
  expect((await list('?q=%20%20')).page.total).toBe(4);
});

test('filters by status', async () => {
  const min = await signUpUser(app);
  await signUpUser(app, 'fah@mail.com');
  await prisma.user.update({ where: { id: min.userId }, data: { status: 'SUSPENDED' } });

  expect(emails((await list('?status=SUSPENDED')).page.data)).toEqual(['min@mail.com']);
  expect(emails((await list('?status=ACTIVE')).page.data)).not.toContain('min@mail.com');
  expect((await admin.api.get('/admin/users?status=DELETED')).status).toBe(400);
});

test('paginates', async () => {
  await signUpAt('a@mail.com', '2026-12-01T00:00:00Z');
  await signUpAt('b@mail.com', '2026-12-02T00:00:00Z');
  await signUpAt('c@mail.com', '2026-12-03T00:00:00Z');
  const first = (await list('?limit=2')).page;
  expect(first).toMatchObject({ total: 4, totalPages: 2 });
  expect(first.data).toHaveLength(2);
  const second = (await list('?limit=2&page=2')).page;
  // ADMIN สมัครตอนเริ่ม test จึงใหม่สุด
  expect(emails(first.data)).toEqual(['admin@mail.com', 'c@mail.com']);
  expect(emails(second.data)).toEqual(['b@mail.com', 'a@mail.com']);
  expect((await list('?limit=2&page=3')).page.data).toEqual([]);
});
