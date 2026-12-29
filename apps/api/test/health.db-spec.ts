import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { createTestApp, fromIp } from './support/app';

let app: NestExpressApplication;
beforeAll(async () => {
  app = await createTestApp();
});
afterAll(() => app.close());

const get = (path: string) => request(app.getHttpServer()).get(path).set(fromIp('10.9.1.1'));

test('answers without login, tells nothing else and is never cached', async () => {
  const response = await get('/health');
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: 'ok' });
  expect(response.headers['cache-control']).toBe('no-store');
});

// ตัวปลุกและการรอ api ตื่นเรียกถี่ได้ แต่ต้องไม่กินโควต้าของคำขออื่นจาก IP เดียวกัน (spec ข้อ 11)
test('is not rate limited and does not use up the limit of other endpoints', async () => {
  const statuses = new Set<number>();
  for (let count = 0; count < 105; count++) statuses.add((await get('/health')).status);
  expect([...statuses]).toEqual([200]);
  expect((await get('/categories')).status).toBe(401);
});
