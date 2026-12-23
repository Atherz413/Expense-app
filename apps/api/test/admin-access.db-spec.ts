import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { PrismaService } from '../src/prisma/prisma.service';
import { type Account, loginAdmin, signUpUser } from './support/account';
import { createTestApp, fromIp } from './support/app';
import { truncateAll } from './support/prisma';

type Method = 'get' | 'post' | 'patch' | 'delete';
type Ids = { defaultCategoryId: string; userId: string };

/** ทุก endpoint ของ Admin — เพิ่มแถวเมื่อเพิ่ม endpoint (spec ข้อ 4: Guest 401 / USER 403) */
const ADMIN_ENDPOINTS: [Method, (ids: Ids) => string, object?][] = [
  ['get', () => '/admin/default-categories'],
  [
    'post',
    () => '/admin/default-categories',
    { name: 'ของสะสม', type: 'EXPENSE', costType: 'FLEXIBLE' },
  ],
  ['patch', (ids) => `/admin/default-categories/${ids.defaultCategoryId}`, { name: 'ขนมหวาน' }],
  ['delete', (ids) => `/admin/default-categories/${ids.defaultCategoryId}`],
  ['get', () => '/admin/users?q=min&status=ACTIVE'],
  ['post', (ids) => `/admin/users/${ids.userId}/suspend`],
  ['post', (ids) => `/admin/users/${ids.userId}/activate`],
  ['get', () => '/admin/stats'],
];

let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;
let admin: Account;
let ids: Ids;

beforeAll(async () => {
  app = await createTestApp();
  prisma = app.get(PrismaService);
});
afterAll(() => app.close());
beforeEach(async () => {
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
  admin = await loginAdmin(app);
  const snack = await prisma.defaultCategory.findFirstOrThrow({ where: { name: 'ขนม' } });
  // id ของจริง เพื่อให้ได้ 403 จากสิทธิ์ ไม่ใช่ 404
  ids = { defaultCategoryId: snack.id, userId: user.userId };
});

const names = ADMIN_ENDPOINTS.map(
  ([method, path, body]) =>
    [
      `${method.toUpperCase()} ${path({ defaultCategoryId: ':id', userId: ':id' })}`,
      method,
      path,
      body,
    ] as const,
);

test('covers all 8 admin endpoints', () => {
  expect(ADMIN_ENDPOINTS).toHaveLength(8);
});

test.each(names)('%s: guest 401, USER 403', async (_name, method, path, body) => {
  const url = path(ids);
  const guest = request(app.getHttpServer())[method](url).set(fromIp('10.200.0.1'));
  expect((await (body ? guest.send(body) : guest)).status).toBe(401);
  expect((await user.api[method](url, body)).status).toBe(403);
});

test('ADMIN cannot use USER endpoints', async () => {
  expect((await admin.api.get('/categories')).status).toBe(403);
  expect((await admin.api.get('/transactions')).status).toBe(403);
});

test('USER data is untouched by the refused calls', async () => {
  for (const [method, path, body] of ADMIN_ENDPOINTS) await user.api[method](path(ids), body);
  const snack = await prisma.defaultCategory.findUniqueOrThrow({
    where: { id: ids.defaultCategoryId },
  });
  expect(snack).toMatchObject({ name: 'ขนม', deletedAt: null });
  expect(await prisma.defaultCategory.count()).toBe(20);
  const min = await prisma.user.findUniqueOrThrow({ where: { id: ids.userId } });
  expect(min.status).toBe('ACTIVE');
});
