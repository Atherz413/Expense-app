import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { RecurringMode } from '@expense/shared';
import type {
  LineNotificationType,
  OccurrenceStatus,
  RecurringItem,
} from '../src/generated/prisma/client';
import { LineClient, LineError } from '../src/line/line-client';
import { LineNotifier } from '../src/line/line-notifier';
import { PrismaService } from '../src/prisma/prisma.service';
import { RecurringCron } from '../src/recurring/recurring-cron';
import { type Account, loginUser, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { freezeDate, unfreezeDate } from './support/clock';
import { FakeLineClient } from './support/fake-line-client';
import { lineAccount, linkLine } from './support/line';
import { truncateAll } from './support/prisma';
import { createRecords } from './support/records';

const line = new FakeLineClient();
const MIN = lineAccount(1);
let app: NestExpressApplication;
let prisma: PrismaService;
let notifier: LineNotifier;
let user: Account;
let logged: string[];

/** 09:00 ของ 15 Dec 2026 เวลาไทย */
const NINE = '2026-12-15T02:00:00Z';

beforeAll(async () => {
  freezeDate(NINE);
  app = await createTestApp([], undefined, undefined, line);
  prisma = app.get(PrismaService);
  notifier = app.get(LineNotifier);
});
afterAll(async () => {
  await app.close();
  unfreezeDate();
});
beforeEach(async () => {
  freezeDate(NINE);
  await truncateAll(prisma);
  user = await signUpUser(app);
  await setLineAccount(user, MIN);
  line.reset();
  logged = [];
  for (const level of ['log', 'warn', 'error'] as const) {
    jest.spyOn(Logger.prototype, level).mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(' '));
    });
  }
});
afterEach(() => {
  // log ห้ามมีบัญชี LINE หรือเนื้อหาแจ้งเตือน
  expect(logged.join('\n')).not.toMatch(/U0{20}|Netflix|ค่าไฟ|419/);
  jest.restoreAllMocks();
});

const setLineAccount = (account: Account, lineUserId: string | null) =>
  prisma.user.update({ where: { id: account.userId }, data: { lineUserId } });
async function createItem(name: string, mode: RecurringMode, account = user) {
  const { id } = await prisma.category.upsert({
    where: { id: account.userId },
    update: {},
    create: {
      id: account.userId,
      userId: account.userId,
      name: 'ทดสอบ',
      type: 'EXPENSE',
      costType: 'FIXED',
      sortOrder: 99,
    },
  });
  return createRecords(prisma, account.userId).recurringItem(id, { name, mode });
}
const createRound = (item: RecurringItem, dueDate: string, status: OccurrenceStatus) =>
  prisma.recurringOccurrence.create({
    data: { recurringItemId: item.id, dueDate: new Date(dueDate), status },
  });
/** รอบที่ cron ลงบัญชีให้แล้ว */
async function createBooked(item: RecurringItem, dueDate: string, amount = '419.00') {
  const { id: transactionId } = await createRecords(prisma, item.userId).transaction(
    item.categoryId,
    { amount, date: new Date(dueDate), source: 'RECURRING' },
  );
  const round = await createRound(item, dueDate, 'PAID');
  return prisma.recurringOccurrence.update({ where: { id: round.id }, data: { transactionId } });
}
const mark = (occurrenceId: string, type: LineNotificationType) =>
  prisma.lineNotification.create({ data: { occurrenceId, type, sentAt: new Date() } });
const texts = () => line.pushes.flatMap((push) => push.texts);
const rowCount = () => prisma.lineNotification.count();
const NETFLIX_TODAY = "Netflix ฿419.00 ลงบัญชีให้แล้ว ถ้าไม่ได้ถูกตัดเงิน กด 'ไม่ได้ตัด' ในแอป";

describe('what is sent', () => {
  test('all four kinds, the ones that cannot wait first, once, each with a link to its item', async () => {
    const netflix = await createItem('Netflix', 'AUTO');
    const bill = await createItem('ค่าไฟ', 'REMIND');
    const water = await createItem('ค่าน้ำ', 'REMIND');
    await createBooked(netflix, '2026-12-15');
    await createRound(bill, '2026-11-15', 'OVERDUE');
    await createRound(bill, '2026-12-15', 'UPCOMING');
    await createRound(water, '2026-12-18', 'UPCOMING');
    await notifier.run();
    await notifier.run();

    expect(line.pushes).toHaveLength(1);
    const [push] = line.pushes;
    expect(push?.to).toBe(MIN);
    expect(push?.texts).toEqual([
      'ค่าไฟ ครบกำหนดวันนี้',
      'ค่าน้ำ ครบกำหนด 18 Dec 2026 (อีก 3 วัน)',
      'ค่าไฟ เลยกำหนดแล้ว (ครบกำหนด 15 Nov 2026)',
      NETFLIX_TODAY,
    ]);
    const origin = app.get(ConfigService).get<string>('WEB_ORIGIN');
    expect(push?.urls[1]).toBe(`${origin}/recurring/${water.id}?openExternalBrowser=1`);
    expect(await rowCount()).toBe(4);
  });

  test('the booked amount, not the price the item has now', async () => {
    const netflix = await createItem('Netflix', 'AUTO');
    await createBooked(netflix, '2026-12-15', '379.00');
    await notifier.run();
    expect(texts()[0]).toContain('฿379.00');
  });

  test('a missed "3 days before" or "due today" is not sent later, a missed booking is', async () => {
    const bill = await createItem('ค่าไฟ', 'REMIND');
    await createRound(bill, '2026-12-17', 'UPCOMING'); // อีก 2 วัน
    await createRound(bill, '2026-12-14', 'UPCOMING'); // เมื่อวาน cron ยังไม่ปิด
    await createBooked(await createItem('Netflix', 'AUTO'), '2026-12-10');
    await notifier.run();
    expect(texts()).toEqual([expect.stringContaining('(รอบ 10 Dec 2026)')]);
  });

  test('nothing for a skipped, deleted or marked round, a deleted item or a waiting AUTO', async () => {
    const netflix = await createItem('Netflix', 'AUTO');
    await createRound(netflix, '2026-12-15', 'UPCOMING');
    await createRound(netflix, '2026-11-15', 'SKIPPED');
    await mark((await createBooked(netflix, '2026-10-15')).id, 'AUTO_PAID');
    const deletedRound = await createBooked(netflix, '2026-09-15');
    const deletedAt = new Date();
    await prisma.recurringOccurrence.update({
      where: { id: deletedRound.id },
      data: { deletedAt },
    });
    const gone = await createItem('ค่าไฟ', 'REMIND');
    await createRound(gone, '2026-11-15', 'OVERDUE');
    await prisma.recurringItem.update({ where: { id: gone.id }, data: { deletedAt } });
    await notifier.run();
    expect(line.pushes).toEqual([]);
  });

  test('nobody without LINE, and a suspended user gets the backlog after coming back', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    await createBooked(await createItem('Netflix', 'AUTO', other), '2026-12-15');
    await createBooked(await createItem('Netflix', 'AUTO'), '2026-12-15');
    const setStatus = (status: 'ACTIVE' | 'SUSPENDED') =>
      prisma.user.update({ where: { id: user.userId }, data: { status } });
    await setStatus('SUSPENDED');
    await notifier.run();
    expect(line.pushes).toEqual([]);

    await setStatus('ACTIVE');
    freezeDate('2026-12-16T02:00:00Z');
    await notifier.run();
    expect(line.pushes.map((push) => push.to)).toEqual([MIN]);
    expect(texts()).toEqual([expect.stringContaining('(รอบ 15 Dec 2026)')]);
  });

  test('from linking on: old rounds stay quiet, the next booking is sent', async () => {
    await setLineAccount(user, null);
    const netflix = await createItem('Netflix', 'AUTO');
    for (const date of ['2026-10-15', '2026-11-15', '2026-12-15']) {
      await createBooked(netflix, date);
    }
    await linkLine(app, line, user);
    await notifier.run();
    expect(line.pushes).toEqual([]);

    freezeDate('2027-01-15T02:00:00Z');
    await app.get(RecurringCron).run();
    await notifier.run();
    expect(texts()).toEqual([NETFLIX_TODAY]);
  });

  test('a bill paid before 09:00 is not mentioned', async () => {
    const bill = await createItem('ค่าไฟ', 'REMIND');
    const { id } = await createRound(bill, '2026-12-15', 'UPCOMING');
    freezeDate('2026-12-15T01:00:00Z');
    user = await loginUser(app);
    await user.api
      .post(`/recurring-occurrences/${id}/pay`, {
        amount: '1250',
        date: '2026-12-15',
        paymentChannelId: null,
      })
      .expect(201);
    freezeDate(NINE);
    await notifier.run();
    expect(line.pushes).toEqual([]);
  });
});

test('7 messages for one user are 2 pushes', async () => {
  const netflix = await createItem('Netflix', 'AUTO');
  for (let month = 1; month <= 7; month += 1) await createBooked(netflix, `2026-0${month}-15`);
  await notifier.run();
  expect(line.pushes.map((push) => push.texts.length)).toEqual([5, 2]);
  expect(new Set(line.pushes.map((push) => push.retryKey)).size).toBe(2);
  expect(await rowCount()).toBe(7);
});

describe('at most 10 messages for one user in a run', () => {
  /** ของค้าง 12 รอบ เดือนละรอบ 15 Dec 2025 ถึง 15 Nov 2026 */
  async function createBacklog(account = user) {
    const netflix = await createItem('Netflix', 'AUTO', account);
    for (let month = 0; month < 12; month += 1) {
      const date = new Date(Date.UTC(2025, 11 + month, 15)).toISOString().slice(0, 10);
      await createBooked(netflix, date);
    }
  }

  test('what cannot be sent later goes first, the rest follows in the next run', async () => {
    await createBacklog();
    const bill = await createItem('ค่าไฟ', 'REMIND');
    await createRound(bill, '2026-12-15', 'UPCOMING');
    await createRound(bill, '2026-12-18', 'UPCOMING');
    await notifier.run();
    expect(line.pushes.map((push) => push.texts.length)).toEqual([5, 5]);
    expect(texts().slice(0, 3)).toEqual([
      'ค่าไฟ ครบกำหนดวันนี้',
      'ค่าไฟ ครบกำหนด 18 Dec 2026 (อีก 3 วัน)',
      expect.stringContaining('(รอบ 15 Dec 2025)'),
    ]);

    await notifier.run();
    expect(texts()).toHaveLength(14);
    expect(new Set(texts()).size).toBe(14);
    expect(texts().at(-1)).toContain('(รอบ 15 Nov 2026)');
    await notifier.run();
    expect(line.pushes).toHaveLength(3);
    expect(await rowCount()).toBe(14);
  });

  test('the next user still gets theirs', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    await setLineAccount(other, lineAccount(2));
    await createBacklog();
    await createBooked(await createItem('Netflix', 'AUTO', other), '2026-12-15');
    await notifier.run();
    expect(line.pushes.map((push) => [push.to, push.texts.length])).toEqual([
      [MIN, 5],
      [MIN, 5],
      [lineAccount(2), 1],
    ]);
  });
});

describe('sent once', () => {
  const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  /** ตัด connection ที่ถือ lock ของการส่งอยู่ เหมือน DB หลุดหรือ transaction หมดเวลา */
  const cutConnection = async () => {
    const cut = await prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT pg_terminate_backend(pid) AS ok FROM pg_locks
      WHERE locktype = 'advisory' AND granted AND pid <> pg_backend_pid()
        AND database = (SELECT oid FROM pg_database WHERE datname = current_database())
        AND pid IN (SELECT pid FROM pg_stat_activity WHERE state = 'idle in transaction')`;
    expect(cut).toEqual([{ ok: true }]);
  };

  beforeEach(async () => {
    await createBooked(await createItem('Netflix', 'AUTO'), '2026-12-15');
  });

  test('when several runs overlap', async () => {
    line.onPush = () => wait(150);
    await Promise.all([notifier.run(), notifier.run(), notifier.run()]);
    expect(line.pushes).toHaveLength(1);
    expect(await rowCount()).toBe(1);
  });

  test('the user can still save things while LINE is slow', async () => {
    let status = 0;
    line.onPush = async () => {
      status = (await user.api.post('/payment-channels', { name: 'KBank' })).status;
    };
    await notifier.run();
    expect(status).toBe(201);
  });

  test('is recorded in a new transaction when the first one is lost after LINE accepted', async () => {
    line.onPush = cutConnection;
    await notifier.run();
    expect(await rowCount()).toBe(1);
    await notifier.run();
    expect(line.pushes).toHaveLength(1);
  });

  test('uses the same retry key when the api died before recording', async () => {
    const transaction = prisma.$transaction.bind(prisma);
    line.onPush = async () => {
      await cutConnection();
      jest.spyOn(prisma, '$transaction').mockRejectedValue(new Error('down'));
    };
    await notifier.run();
    expect(await rowCount()).toBe(0);

    jest.spyOn(prisma, '$transaction').mockImplementation(transaction);
    line.onPush = () => undefined;
    await notifier.run();
    expect(line.pushes).toHaveLength(2);
    expect(line.pushes[1]?.retryKey).toBe(line.pushes[0]?.retryKey);
    expect(await rowCount()).toBe(1);
  });

  test.each([
    ['unlinked', { lineUserId: null }],
    ['linked another LINE account', { lineUserId: lineAccount(2) }],
    ['was suspended', { status: 'SUSPENDED' as const }],
  ])('no retry to someone who %s while LINE was failing', async (_name, change) => {
    const recipients: string[] = [];
    const failingFetch: typeof fetch = async (_url, init) => {
      recipients.push((JSON.parse(init?.body as string) as { to: string }).to);
      await prisma.user.update({ where: { id: user.userId }, data: change });
      return new Response('{}', { status: 500 });
    };
    const settings = { channelSecret: 's', accessToken: 't', basicId: '@fake' };
    const client = new LineClient(settings, failingFetch, { timeoutMs: 1_000, retryDelayMs: 1 });
    await new LineNotifier(prisma, client, app.get(ConfigService)).run();
    expect(recipients).toEqual([MIN]);
    expect(await rowCount()).toBe(0);
  });

  // เวลาจริงราว 21 วินาที: พิสูจน์ว่า transaction อยู่ได้นานพอ ย่อเวลาแล้วจะไม่ได้ทดสอบค่าที่ใช้จริง
  test('LINE hangs for 10 seconds, then accepts the retry after almost 10 more', async () => {
    const keys: (string | null)[] = [];
    const slowFetch: typeof fetch = async (_url, init) => {
      keys.push(new Headers(init?.headers).get('x-line-retry-key'));
      const signal = init?.signal as AbortSignal;
      const isFirst = keys.length === 1;
      return new Promise<Response>((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason as Error));
        if (!isFirst) setTimeout(() => resolve(new Response('{}')), 9_500);
      });
    };
    const settings = { channelSecret: 's', accessToken: 't', basicId: '@fake' };
    const slow = new LineNotifier(
      prisma,
      new LineClient(settings, slowFetch),
      app.get(ConfigService),
    );
    const save = jest.spyOn(prisma, '$transaction');
    const startedAt = performance.now();
    await slow.run();
    expect(performance.now() - startedAt).toBeGreaterThan(20_000);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    expect(await rowCount()).toBe(1);
    // transaction แรกจบเอง ไม่ต้องพึ่งการจดซ้ำ
    expect(save).toHaveBeenCalledTimes(1);
    await notifier.run();
    expect(line.pushes).toEqual([]);
  }, 40_000);
});

describe('when LINE refuses', () => {
  let other: Account;
  beforeEach(async () => {
    other = await signUpUser(app, 'other@mail.com');
    await setLineAccount(other, lineAccount(2));
    await createBooked(await createItem('Netflix', 'AUTO'), '2026-12-15');
    await createBooked(await createItem('Netflix', 'AUTO', other), '2026-12-15');
  });
  const failFirst = (error: Error) => {
    line.onPush = () => {
      if (line.pushes.length === 1) throw error;
    };
  };

  test.each(['rejected', 'timeout', 'unavailable'] as const)(
    '%s for one user does not stop the others, and is sent the next day',
    async (problem) => {
      failFirst(new LineError(problem, 400, 'request-1'));
      await notifier.run();
      expect(line.pushes).toHaveLength(2);
      expect(await rowCount()).toBe(1);
      expect(logged).toHaveLength(1);
      expect(logged[0]).toContain('request-1');

      freezeDate('2026-12-16T02:00:00Z');
      await notifier.run();
      expect(line.pushes).toHaveLength(3);
      expect(await rowCount()).toBe(2);
    },
  );

  test.each(['quota', 'rate-limit', 'auth'] as const)('%s stops the whole run', async (problem) => {
    failFirst(new LineError(problem, 429));
    await notifier.run();
    expect(line.pushes).toHaveLength(1);
    expect(await rowCount()).toBe(0);
    await notifier.run();
    expect(await rowCount()).toBe(2);
  });
});

test.each([
  ['08:59', '2026-12-15T01:59:00Z', 0],
  ['09:00', '2026-12-15T02:00:00Z', 1],
  ['20:59', '2026-12-15T13:59:00Z', 1],
  ['21:00', '2026-12-15T14:00:00Z', 0],
])('an api that starts at %s catches up only during the day', async (_time, instant, pushes) => {
  await createBooked(await createItem('Netflix', 'AUTO'), '2026-12-15');
  freezeDate(instant);
  await notifier.catchUp();
  expect(line.pushes).toHaveLength(pushes);
});

test('without LINE settings the job does nothing', async () => {
  await createBooked(await createItem('Netflix', 'AUTO'), '2026-12-15');
  const query = jest.spyOn(prisma.user, 'findMany');
  const disabled = new LineNotifier(prisma, new LineClient(null), app.get(ConfigService));
  await disabled.run();
  expect(query).not.toHaveBeenCalled();
  expect(await rowCount()).toBe(0);
});
