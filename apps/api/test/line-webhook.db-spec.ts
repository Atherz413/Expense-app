import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { LineError } from '../src/line/line-client';
import { PrismaService } from '../src/prisma/prisma.service';
import { type Account, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { freezeDate, unfreezeDate } from './support/clock';
import { FakeLineClient } from './support/fake-line-client';
import { block, chat, lineAccount, linkLine, requestCode, sendEvents } from './support/line';
import { truncateAll } from './support/prisma';

const line = new FakeLineClient();
let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;
/** ตัวนับการเดาอยู่ใน memory ของ api แต่ละ test จึงใช้คนละบัญชี LINE */
let me: string;
let accountCount = 0;

beforeAll(async () => {
  freezeDate('2026-12-01T05:00:00Z');
  app = await createTestApp([], undefined, undefined, line);
  prisma = app.get(PrismaService);
});
afterAll(async () => {
  await app.close();
  unfreezeDate();
});
beforeEach(async () => {
  freezeDate('2026-12-01T05:00:00Z');
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
  line.reset();
  accountCount += 1;
  me = lineAccount(accountCount);
});
afterEach(() => jest.restoreAllMocks());

const send = (...events: object[]) => sendEvents(app, line, events);
const texts = () => line.replies.map((reply) => reply.text);
const isLinked = async () => (await prisma.user.count({ where: { lineUserId: me } })) === 1;
const wrongCode = (code: string, step = 1) =>
  ((Number(code) + step) % 1_000_000).toString().padStart(6, '0');
const secondsAgo = (seconds: number) => Date.now() - seconds * 1000;
async function until(check: () => Promise<boolean> | boolean) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('never happened');
}
const LINKED = 'ผูก LINE สำเร็จ จะแจ้งเตือนรายการประจำทุกวันเวลา 09:00';
const INVALID = 'รหัสไม่ถูกต้องหรือหมดอายุ กรุณาขอรหัสใหม่ในหน้าตั้งค่า';
const WAIT = 'ลองผิดหลายครั้งเกินไป กรุณารอ 10 นาที';

describe('signature', () => {
  const post = (body: string, signature?: string) => {
    const pending = request(app.getHttpServer())
      .post('/line/webhook')
      .set('content-type', 'application/json; charset=utf-8');
    if (signature !== undefined) void pending.set('x-line-signature', signature);
    return pending.send(body);
  };

  test('a missing, wrong or borrowed signature is 401 and changes nothing', async () => {
    const code = await requestCode(user);
    const body = JSON.stringify({ events: [chat(me, code)] });
    const changed = body.replace(code, wrongCode(code));
    for (const [content, signature] of [
      [body, undefined],
      [body, ''],
      [body, 'wrong'],
      [body, line.sign(`${body} `)],
      [changed, line.sign(body)],
    ] as const) {
      expect((await post(content, signature)).status).toBe(401);
    }
    expect(line.replies).toEqual([]);
    expect(await isLinked()).toBe(false);
    // รหัสยังใช้ได้ และการปลอมลายเซ็นไม่นับเป็นการเดาของเจ้าของ LINE
    await post(body, line.sign(body)).expect(200);
    expect(await isLinked()).toBe(true);
  });

  test('is checked on the bytes, so Thai, emoji and odd spacing pass', async () => {
    const body = `{ "events" : [ ${JSON.stringify(chat(me, 'สวัสดี 😀'))} ] }`;
    await post(body, line.sign(body)).expect(200);
  });

  test('the check from the LINE console has no events', async () => {
    await send().expect(200);
  });
});

describe('what counts as a code', () => {
  test('a code typed in a group or a room does nothing and is not answered', async () => {
    const code = await requestCode(user);
    const group = { type: 'group', groupId: 'C1', userId: me };
    const room = { type: 'room', roomId: 'R1', userId: me };
    for (const source of [group, room]) {
      // เกิน 5 ครั้งเพื่อดูว่าไม่นับเป็นการเดาด้วย
      const events = Array.from({ length: 6 }, () => chat(me, code, { source }));
      await send(...events).expect(200);
    }
    expect(line.replies).toEqual([]);
    expect(await isLinked()).toBe(false);
    await send(chat(me, code));
    expect(texts()).toEqual([LINKED]);
  });

  test('other messages and events are ignored without an answer', async () => {
    const unknown = { type: 'somethingNew', webhookEventId: 'x' };
    await send(
      chat(me, 'สวัสดี'),
      chat(me, '12345'),
      chat(me, '1234567'),
      chat(me, 'รหัส 123456'),
      { ...chat(me, ''), message: { type: 'sticker', id: '1' } },
      { ...block(me), type: 'follow', replyToken: 'r' },
      unknown,
      {},
    ).expect(200);
    expect(line.replies).toEqual([]);
  });
});

describe('guessing', () => {
  test('5 wrong codes, one warning, then silence for 10 minutes even with the right code', async () => {
    const code = await requestCode(user);
    for (let step = 1; step <= 5; step += 1) await send(chat(me, wrongCode(code, step)));
    await send(chat(me, code));
    await send(chat(me, code));
    expect(texts()).toEqual([INVALID, INVALID, INVALID, INVALID, INVALID, WAIT]);
    expect(await isLinked()).toBe(false);

    // คนอื่นยังผูกได้
    const other = lineAccount(9_000);
    await send(chat(other, code));
    expect(texts().at(-1)).toBe(LINKED);
    await user.api.delete('/line/link').expect(204);

    const next = await requestCode(user);
    jest.setSystemTime(new Date(Date.now() + 9 * 60_000));
    await send(chat(me, next));
    expect(await isLinked()).toBe(false);
    jest.setSystemTime(new Date(Date.now() + 60_000));
    await prisma.user.update({
      where: { id: user.userId },
      data: { lineLinkCodeExpiresAt: new Date(Date.now() + 60_000) },
    });
    await send(chat(me, next));
    expect(await isLinked()).toBe(true);
  });

  test('linking with your own code in between does not give more tries', async () => {
    for (let round = 0; round < 3; round += 1) {
      const code = await requestCode(user);
      for (let step = 1; step <= 2; step += 1) await send(chat(me, wrongCode(code, step)));
      await send(chat(me, code));
      await user.api.delete('/line/link').expect(204);
    }
    expect(texts()).toEqual([INVALID, INVALID, LINKED, INVALID, INVALID, LINKED, INVALID, WAIT]);
  });

  test('sending many at once does not give more tries', async () => {
    const code = await requestCode(user);
    await Promise.all(
      Array.from({ length: 20 }, (_, index) => send(chat(me, wrongCode(code, index + 1)))),
    );
    expect(texts().filter((text) => text === INVALID)).toHaveLength(5);
    expect(texts().filter((text) => text === WAIT)).toHaveLength(1);
  });
});

describe('repeated and late events', () => {
  test('an event sent again is handled once', async () => {
    const event = chat(me, await requestCode(user));
    await send(event).expect(200);
    await send({ ...event, deliveryContext: { isRedelivery: true } }).expect(200);
    expect(texts()).toEqual([LINKED]);
  });

  test('a repeat after the api restarted does not call the code wrong', async () => {
    const code = await requestCode(user);
    await send(chat(me, code));
    // id ใหม่ = api ที่เริ่มใหม่จำ event เดิมไม่ได้
    await send(chat(me, code, { isRedelivery: true }));
    expect(texts()).toEqual([LINKED, 'LINE นี้ผูกกับแอปอยู่แล้ว']);
  });

  test('an old block that arrives after linking again does not unlink', async () => {
    await linkLine(app, line, user, me);
    line.onProfileCheck = () => true;
    await send(block(me, { isRedelivery: true })).expect(200);
    await send(block(me, { timestamp: secondsAgo(61) })).expect(200);
    await until(() => line.profileChecks.length === 2);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await isLinked()).toBe(true);
  });

  test('a late block that is still true unlinks', async () => {
    await linkLine(app, line, user, me);
    line.onProfileCheck = () => false;
    await send(block(me, { isRedelivery: true })).expect(200);
    await until(async () => !(await isLinked()));
  });

  test('a late block is not trusted when LINE cannot confirm it', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await linkLine(app, line, user, me);
    line.onProfileCheck = () => {
      throw new LineError('unavailable', 500);
    };
    await send(block(me, { isRedelivery: true })).expect(200);
    await until(() => warn.mock.calls.length > 0);
    expect(await isLinked()).toBe(true);
    expect(JSON.stringify(warn.mock.calls)).not.toContain(me);
  });
});

test('more than 100 calls a minute from one address are all accepted', async () => {
  const statuses: number[] = [];
  for (let batch = 0; batch < 11; batch += 1) {
    const responses = await Promise.all(Array.from({ length: 10 }, () => send()));
    statuses.push(...responses.map((response) => response.status));
  }
  expect(new Set(statuses)).toEqual(new Set([200]));
  expect(statuses).toHaveLength(110);
});

test('when the database fails LINE is asked to send again, and the retry works', async () => {
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  const event = chat(me, await requestCode(user));
  const failing = jest.spyOn(prisma, '$transaction').mockRejectedValue(new Error('down'));
  for (let attempt = 0; attempt < 7; attempt += 1) await send(event).expect(500);
  expect(line.replies).toEqual([]);
  failing.mockRestore();
  await send(event).expect(200);
  expect(texts()).toEqual([LINKED]);
});
