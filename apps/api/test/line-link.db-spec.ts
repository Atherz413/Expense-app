import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type ApiError,
  type CreateRecurringItemInput,
  recurringItemDetailSchema,
} from '@expense/shared';
import request, { type Response } from 'supertest';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { PrismaService } from '../src/prisma/prisma.service';
import { RecurringCron } from '../src/recurring/recurring-cron';
import { type Account, loginAdmin, loginUser, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { freezeDate, unfreezeDate } from './support/clock';
import { FakeLineClient } from './support/fake-line-client';
import {
  block,
  chat,
  getLink,
  lineAccount,
  linkLine,
  requestCode,
  sendEvents,
} from './support/line';
import { truncateAll } from './support/prisma';

const line = new FakeLineClient();
/** ตัวนับการเดาอยู่ใน memory ของ api แต่ละ test จึงใช้คนละบัญชี LINE */
let mine: string;
let theirs: string;
let accountCount = 0;
let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;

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
  accountCount += 2;
  mine = lineAccount(accountCount);
  theirs = lineAccount(accountCount + 1);
  line.reset();
});

const send = (...events: object[]) => sendEvents(app, line, events);
const lastReply = () => line.replies.at(-1)?.text;
const minutesLater = (minutes: number) =>
  jest.setSystemTime(new Date(Date.now() + minutes * 60_000));
const linkedAccounts = async () =>
  (await prisma.user.findMany({ where: { lineUserId: { not: null } } })).map((row) => [
    row.email,
    row.lineUserId,
  ]);
const INVALID = 'รหัสไม่ถูกต้องหรือหมดอายุ กรุณาขอรหัสใหม่ในหน้าตั้งค่า';

describe('linking with a code', () => {
  test('a code from the settings page links the LINE account that sends it', async () => {
    expect(await getLink(user)).toEqual({
      isAvailable: true,
      isLinked: false,
      addFriendUrl: 'https://line.me/R/ti/p/%40fake',
      code: null,
    });
    const code = await requestCode(user);
    expect(code).toMatch(/^\d{6}$/);
    // เปิดหน้าใหม่ยังเห็นรหัสเดิม
    expect((await getLink(user)).code).toMatchObject({ value: code });

    await send(chat(mine, ` ${code} `)).expect(200);
    expect(lastReply()).toBe('ผูก LINE สำเร็จ จะแจ้งเตือนรายการประจำทุกวันเวลา 09:00');
    expect(await getLink(user)).toMatchObject({ isLinked: true, code: null });
    expect(await linkedAccounts()).toEqual([['min@mail.com', mine]]);
  });

  test('a code works for 10 minutes', async () => {
    const code = await requestCode(user);
    minutesLater(10);
    await send(chat(mine, code));
    expect(lastReply()).toBe(INVALID);
    expect(await linkedAccounts()).toEqual([]);
    user = await loginUser(app);
    expect((await getLink(user)).code).toBeNull();
    await linkLine(app, line, user, mine);
    expect(await linkedAccounts()).toHaveLength(1);
  });

  test('a new code replaces the old one, and a code is used once', async () => {
    const old = await requestCode(user);
    const code = await requestCode(user);
    expect(code).not.toBe(old);
    await send(chat(mine, old));
    expect(lastReply()).toBe(INVALID);
    await send(chat(mine, code));
    await send(chat(theirs, code));
    expect(lastReply()).toBe(INVALID);
    expect(await linkedAccounts()).toEqual([['min@mail.com', mine]]);
  });

  test('two chats sending the same code at once link only one', async () => {
    const code = await requestCode(user);
    await Promise.all([send(chat(mine, code)), send(chat(theirs, code))]);
    expect(await linkedAccounts()).toHaveLength(1);
    expect(line.replies.map((reply) => reply.text).sort()).toEqual([
      'ผูก LINE สำเร็จ จะแจ้งเตือนรายการประจำทุกวันเวลา 09:00',
      INVALID,
    ]);
    await user.api.delete('/line/link').expect(204);
  });

  test('one chat sending the codes of two users at once links only one', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    const codes = [await requestCode(user), await requestCode(other)];
    const responses = await Promise.all(codes.map((code) => send(chat(mine, code))));
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(await linkedAccounts()).toHaveLength(1);
  });

  test('a LINE account that belongs to another user has to be unlinked there first', async () => {
    await linkLine(app, line, user, mine);
    const other = await signUpUser(app, 'other@mail.com');
    const code = await requestCode(other);
    await send(chat(mine, code));
    expect(lastReply()).toBe('LINE นี้ผูกกับบัญชีอื่นอยู่แล้ว ยกเลิกการผูกในบัญชีนั้นก่อน');
    expect(await linkedAccounts()).toEqual([['min@mail.com', mine]]);

    await user.api.delete('/line/link').expect(204);
    await send(chat(mine, code));
    expect(await linkedAccounts()).toEqual([['other@mail.com', mine]]);
  });

  test('a linked user cannot ask for a code', async () => {
    await linkLine(app, line, user, mine);
    const response = await user.api.post('/line/link-code').expect(409);
    expect((response.body as ApiError).message).toBe('ผูก LINE อยู่แล้ว ยกเลิกการผูกก่อน');
  });

  test('the code of a suspended user does not work', async () => {
    const code = await requestCode(user);
    await prisma.user.update({ where: { id: user.userId }, data: { status: 'SUSPENDED' } });
    await send(chat(mine, code));
    expect(lastReply()).toBe(INVALID);
    expect(await linkedAccounts()).toEqual([]);
  });

  test('a code that another user holds is drawn again', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    const taken = await requestCode(other);
    let tries = 0;
    // บังคับให้ครั้งแรกสุ่มได้รหัสของคนอื่น
    const crypto = jest.requireActual<typeof import('node:crypto')>('node:crypto');
    const draw = jest.spyOn(crypto, 'randomInt').mockImplementation(() => {
      tries += 1;
      return tries === 1 ? Number(taken) : (Number(taken) + 1) % 1_000_000;
    });
    try {
      expect(Number(await requestCode(user))).toBe((Number(taken) + 1) % 1_000_000);
      expect(tries).toBe(2);
    } finally {
      draw.mockRestore();
    }
  });
});

describe('unlinking', () => {
  test('from the settings page, as often as you like', async () => {
    await linkLine(app, line, user, mine);
    await user.api.delete('/line/link').expect(204);
    await user.api.delete('/line/link').expect(204);
    expect(await getLink(user)).toMatchObject({ isLinked: false, code: null });
  });

  test('also throws away a code that is waiting', async () => {
    const code = await requestCode(user);
    await user.api.delete('/line/link').expect(204);
    await send(chat(mine, code));
    expect(await linkedAccounts()).toEqual([]);
  });

  test('by blocking the official account', async () => {
    await linkLine(app, line, user, mine);
    await send(block(theirs));
    expect(await linkedAccounts()).toHaveLength(1);
    await send(block(mine)).expect(200);
    expect(await linkedAccounts()).toEqual([]);
  });
});

describe('rounds from before linking', () => {
  const day = (date: Date) => date.toISOString().slice(0, 10);
  const rows = async () =>
    (await prisma.lineNotification.findMany({ include: { occurrence: true } }))
      .map((row) => `${day(row.occurrence.dueDate)} ${row.type}`)
      .sort();
  const parse = (response: Response) => recurringItemDetailSchema.parse(response.body);
  async function input(override: Partial<CreateRecurringItemInput>) {
    const where = { userId: user.userId, name: 'Subscription', deletedAt: null };
    const { id: categoryId } = await prisma.category.findFirstOrThrow({ where });
    return {
      name: 'ค่าไฟ',
      amount: '1250.00',
      categoryId,
      paymentChannelId: null,
      cycle: 'MONTHLY',
      dueDay: 15,
      dueMonth: null,
      mode: 'REMIND',
      ...override,
    };
  }
  const create = async (override: Partial<CreateRecurringItemInput> = {}) =>
    parse(await user.api.post('/recurring-items', await input(override)).expect(201));
  async function moveTo(date: string) {
    freezeDate(`${date}T05:00:00Z`);
    await app.get(RecurringCron).run();
    user = await loginUser(app);
  }
  const roundOn = async (recurringItemId: string, dueDate: string) =>
    (
      await prisma.recurringOccurrence.findFirstOrThrow({
        where: { recurringItemId, dueDate: new Date(dueDate), deletedAt: null },
      })
    ).id;
  const pay = async (id: string, date: string) =>
    user.api
      .post(`/recurring-occurrences/${id}/pay`, { amount: '1250', date, paymentChannelId: null })
      .expect(201);

  test('are closed for LINE when linking, months of them', async () => {
    await create({ name: 'Netflix', mode: 'AUTO' });
    await create();
    await moveTo('2027-02-20');
    await linkLine(app, line, user, mine);
    expect(await rows()).toEqual(
      ['2026-12-15', '2027-01-15', '2027-02-15']
        .flatMap((date) => [`${date} AUTO_PAID`, `${date} OVERDUE`])
        .flatMap((row) => [row, row]),
    );
  });

  test('are closed again when linking after a break', async () => {
    await create({ name: 'Netflix', mode: 'AUTO' });
    await moveTo('2026-12-16');
    await linkLine(app, line, user, mine);
    await user.api.delete('/line/link').expect(204);
    await moveTo('2027-01-16');
    expect(await rows()).toEqual(['2026-12-15 AUTO_PAID', '2026-12-15 OVERDUE']);
    await linkLine(app, line, user, mine);
    expect(await rows()).toEqual([
      '2026-12-15 AUTO_PAID',
      '2026-12-15 OVERDUE',
      '2027-01-15 AUTO_PAID',
      '2027-01-15 OVERDUE',
    ]);
  });

  test('an overdue bill can be paid after linking', async () => {
    const bill = await create();
    await moveTo('2026-12-20');
    await linkLine(app, line, user, mine);
    await pay(await roundOn(bill.id, '2026-12-15'), '2026-12-20');
  });

  test('a bill due today can be paid after linking, and is still overdue news tomorrow', async () => {
    const bill = await create();
    await moveTo('2026-12-15');
    await linkLine(app, line, user, mine);
    expect(await rows()).toEqual(['2026-12-15 AUTO_PAID']);
    await pay(await roundOn(bill.id, '2026-12-15'), '2026-12-15');
  });

  test('a bill due today can be switched to AUTO after linking', async () => {
    const bill = await create();
    await moveTo('2026-12-15');
    await linkLine(app, line, user, mine);
    const body = await input({ mode: 'AUTO' });
    await user.api.put(`/recurring-items/${bill.id}`, body).expect(200);
    expect(await prisma.transaction.count()).toBe(1);
  });
});

describe('access', () => {
  const requests = [
    ['get', '/line/link'],
    ['post', '/line/link-code'],
    ['delete', '/line/link'],
  ] as const;

  test('only a signed-in USER, and nothing is cached, not even an error', async () => {
    const admin = await loginAdmin(app);
    for (const [method, path] of requests) {
      const asAdmin = await admin.api[method](path);
      const asGuest = await request(app.getHttpServer())[method](path);
      expect([path, asAdmin.status, asGuest.status]).toEqual([path, 403, 401]);
      const responses = [asAdmin, asGuest, await user.api[method](path)];
      expect(responses.map((response) => response.headers['cache-control'])).toEqual([
        'no-store',
        'no-store',
        'no-store',
      ]);
    }
  });

  test('the LINE id never leaves the api', async () => {
    await linkLine(app, line, user, mine);
    expect(JSON.stringify((await user.api.get('/line/link')).body)).not.toContain(mine);
  });
});

describe('without LINE settings', () => {
  let disabled: NestExpressApplication;
  beforeAll(async () => {
    disabled = await createTestApp();
  });
  afterAll(() => disabled.close());

  test('the page can say so, a code is refused, unlinking still works', async () => {
    await linkLine(app, line, user, mine);
    const account = await loginUser(disabled);
    expect(await getLink(account)).toEqual({
      isAvailable: false,
      isLinked: true,
      addFriendUrl: null,
      code: null,
    });
    await account.api.delete('/line/link').expect(204);
    await account.api.post('/line/link-code').expect(503);
    await sendEvents(disabled, line, [chat(mine, '482915')]).expect(401);
  });
});
