import type { NestExpressApplication } from '@nestjs/platform-express';
import { authSessionSchema } from '@expense/shared';
import request from 'supertest';
import { seedAdmin } from '../../prisma/seed/seed';
import { PrismaService } from '../../src/prisma/prisma.service';
import { fromIp } from './app';

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';

const password = 'Secret1';
let ipCounter = 0;

/** แต่ละคำขอมาจากคนละ IP เพื่อไม่ให้ rate limit ปนกับเรื่องที่กำลังทดสอบ */
function uniqueIp(): string {
  ipCounter += 1;
  return `10.${2 + Math.floor(ipCounter / 62_500)}.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
}

function clientFor(app: NestExpressApplication, accessToken: string) {
  const call = (method: Method) => (path: string, body?: object) => {
    const pending = request(app.getHttpServer())
      [method](path)
      .set(fromIp(uniqueIp()))
      .set('authorization', `Bearer ${accessToken}`);
    return body ? pending.send(body) : pending;
  };
  return {
    get: call('get'),
    post: call('post'),
    put: call('put'),
    patch: call('patch'),
    delete: call('delete'),
  };
}

export type Account = { userId: string; accessToken: string; api: ReturnType<typeof clientFor> };

async function authenticate(
  app: NestExpressApplication,
  path: string,
  body: object,
): Promise<Account> {
  const response = await request(app.getHttpServer()).post(path).set(fromIp(uniqueIp())).send(body);
  const { user, accessToken } = authSessionSchema.parse(response.body);
  return { userId: user.id, accessToken, api: clientFor(app, accessToken) };
}

export const signUpUser = (app: NestExpressApplication, email = 'min@mail.com') =>
  authenticate(app, '/auth/sign-up', { name: 'มิน', email, password });

/** ใช้หลังเลื่อนวัน: access token อายุ 15 นาทีหมดไปแล้ว */
export const loginUser = (app: NestExpressApplication, email = 'min@mail.com') =>
  authenticate(app, '/auth/login', { email, password });

export async function loginAdmin(app: NestExpressApplication): Promise<Account> {
  const email = 'admin@mail.com';
  await seedAdmin(app.get(PrismaService), { name: 'Admin', email, password });
  return authenticate(app, '/auth/login', { email, password });
}
