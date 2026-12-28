import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type ApiError, receiptSchema } from '@expense/shared';
import type { Response } from 'supertest';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { type RawSlip, SlipAiError, type SlipAiProblem } from '../src/ai/slip-ai';
import { PrismaService } from '../src/prisma/prisma.service';
import { SlipReader } from '../src/receipt/slip-reader';
import { StoredFileError } from '../src/storage/receipt-storage';
import { type Account, loginAdmin, signUpUser } from './support/account';
import { createTestApp } from './support/app';
import { freezeDate, unfreezeDate } from './support/clock';
import { FakeReceiptStorage } from './support/fake-receipt-storage';
import { FakeSlipAi, READABLE_SLIP } from './support/fake-slip-ai';
import { untilSomeoneWaits } from './support/locks';
import { truncateAll } from './support/prisma';
import { createRecords } from './support/records';
import { slipImage } from './support/slip-images';

const NOW = '2026-12-27T05:00:00Z';
const storage = new FakeReceiptStorage();
const ai = new FakeSlipAi();
let app: NestExpressApplication;
let prisma: PrismaService;
let reader: SlipReader;
let user: Account;
let records: ReturnType<typeof createRecords>;
let slip: Buffer;
/** การอ่านที่ test ค้างไว้ ปล่อยทุกครั้งหลังจบ test ไม่ให้ค้างข้ามไป test ถัดไป */
let held: (() => void)[] = [];

beforeAll(async () => {
  freezeDate(NOW);
  app = await createTestApp([], storage, ai);
  prisma = app.get(PrismaService);
  reader = app.get(SlipReader);
  slip = await slipImage();
});
afterAll(async () => {
  await app.close();
  unfreezeDate();
});
beforeEach(async () => {
  jest.setSystemTime(new Date(NOW));
  storage.reset();
  ai.reset();
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
  records = createRecords(prisma, user.userId);
});
afterEach(async () => {
  // ใบที่รอคิวอยู่จะถูกหยิบหลังปล่อย ต้องไม่ค้างต่อ
  ai.answer = () => READABLE_SLIP;
  held.forEach((release) => release());
  held = [];
  await reader.idle();
  jest.restoreAllMocks();
});

const upload = (as: Account = user, id?: string) => {
  const pending = as.api.post('/receipts');
  if (id) void pending.field('id', id);
  return pending.attach('file', slip, { filename: 'slip.jpg', contentType: 'image/jpeg' });
};
const uploaded = async (as: Account = user) => {
  const response = await upload(as);
  expect(response.status).toBe(201);
  return receiptSchema.strict().parse(response.body).id;
};
const row = (id: string) => prisma.receipt.findUniqueOrThrow({ where: { id } });
const statusOf = async (id: string) => (await row(id)).status;
const retry = (id: string, as: Account = user) => as.api.post(`/receipts/${id}/retry`);
function expectError(response: Response, status: number, message: string) {
  expect(response.body as ApiError).toMatchObject({ statusCode: status, message });
  expect(response.status).toBe(status);
}
async function until(done: () => boolean | Promise<boolean>) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    if (await done()) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('waited too long');
}
/** ค้างคำตอบของ AI ทุกครั้ง คืนฟังก์ชันปล่อยครั้งที่ n (เริ่มที่ 1) */
function holdAnswers(answers: Record<number, RawSlip> = {}) {
  const gates = new Map<number, () => void>();
  ai.answer = (call) =>
    new Promise((resolve) => {
      const release = () => resolve(answers[call] ?? READABLE_SLIP);
      gates.set(call, release);
      held.push(release);
    });
  return (call: number) => gates.get(call)?.();
}
/** ใบที่รออ่านและมีไฟล์อยู่ใน R2 ลำดับมากกว่า = ใหม่กว่า */
async function waiting(order = 0, image: Buffer | null = slip) {
  const imageKey = `receipts/secret-key-${order}.jpg`;
  if (image) storage.files.set(imageKey, { body: image, contentType: 'image/jpeg' });
  const createdAt = new Date(Date.parse(NOW) - 3_600_000 + order * 1000);
  return (await records.receipt({ status: 'UPLOADED', imageKey, createdAt })).id;
}
const failed = async (retryCount = 0) => {
  const id = await waiting();
  await prisma.receipt.update({ where: { id }, data: { status: 'FAILED', retryCount } });
  return id;
};
const EMPTY = { aiAmount: null, aiDate: null, aiMerchant: null, aiCategoryId: null };
/** ทุกบรรทัดที่ api เขียน log ระหว่าง test */
function collectLogs() {
  const lines: string[] = [];
  for (const level of ['log', 'warn', 'error'] as const) {
    jest.spyOn(Logger.prototype, level).mockImplementation((...args: unknown[]) => {
      lines.push(args.map(String).join(' '));
    });
  }
  return lines;
}

describe('after an upload', () => {
  test('upload answers before the AI does and the slip ends EXTRACTED', async () => {
    const release = holdAnswers();
    const response = await upload();
    expect(response.body).toMatchObject({ status: 'UPLOADED', amount: null });
    const { id } = receiptSchema.parse(response.body);

    await until(() => ai.calls.length === 1);
    expect(await statusOf(id)).toBe('PROCESSING');
    release(1);
    await reader.idle();

    const categories = await prisma.category.findMany({
      where: { userId: user.userId, type: 'EXPENSE', isProtected: false },
      orderBy: { sortOrder: 'asc' },
    });
    const saved = await row(id);
    expect(saved).toMatchObject({
      status: 'EXTRACTED',
      retryCount: 0,
      aiDate: new Date('2026-12-01'),
      aiMerchant: 'ร้านทดสอบ',
    });
    expect(saved.aiAmount?.toFixed(2)).toBe('1250.00');
    expect(ai.calls[0]?.categories).toHaveLength(categories.length);
    expect(categories.find((category) => category.id === saved.aiCategoryId)?.name).toBe(
      ai.calls[0]?.categories[0],
    );
    // ใช้รูปที่ย่อไว้แล้ว ไม่โหลดกลับมาจาก R2
    expect(storage.getCalls).toBe(0);
  });

  test('sending the same id again does not read twice', async () => {
    const id = '019b5e2a-0000-7000-8000-000000000001';
    await upload(user, id);
    await reader.idle();
    const again = await upload(user, id);
    await reader.idle();
    expect(again.body).toMatchObject({ id, status: 'EXTRACTED' });
    expect(ai.calls).toHaveLength(1);
  });

  test('only 100 usable expense categories are sent', async () => {
    await prisma.category.createMany({
      data: Array.from({ length: 120 }, (_, index) => ({
        userId: user.userId,
        name: `หมวด ${index}`,
        type: 'EXPENSE' as const,
        costType: 'FLEXIBLE' as const,
        sortOrder: 100 + index,
      })),
    });
    await uploaded();
    await reader.idle();
    expect(ai.calls[0]?.categories).toHaveLength(100);
    expect(ai.calls[0]?.categories).not.toContain('ไม่ระบุหมวด');
  });
});

describe('claiming', () => {
  test('two claims at once call the AI once', async () => {
    const id = await waiting();
    reader.start(id, user.userId, slip);
    reader.start(id, user.userId, slip);
    await reader.releaseStuck();
    await reader.idle();
    expect(ai.calls).toHaveLength(1);
    expect(await statusOf(id)).toBe('EXTRACTED');
  });

  test('suspended before the claim is not read, read after activation', async () => {
    const id = await waiting();
    const setStatus = (status: 'ACTIVE' | 'SUSPENDED') =>
      prisma.user.update({ where: { id: user.userId }, data: { status } });
    await setStatus('SUSPENDED');
    reader.start(id, user.userId, slip);
    await reader.releaseStuck();
    await reader.idle();
    expect(ai.calls).toHaveLength(0);
    expect(await statusOf(id)).toBe('UPLOADED');

    await setStatus('ACTIVE');
    await reader.releaseStuck();
    await reader.idle();
    expect(await statusOf(id)).toBe('EXTRACTED');
  });

  test('suspended after the claim finishes', async () => {
    ai.answer = async () => {
      await prisma.user.update({ where: { id: user.userId }, data: { status: 'SUSPENDED' } });
      return READABLE_SLIP;
    };
    const id = await uploaded();
    await reader.idle();
    expect(await statusOf(id)).toBe('EXTRACTED');
  });
});

describe('a try that fails', () => {
  const problems: SlipAiProblem[] = [
    'no-key',
    'auth',
    'billing',
    'rate-limit',
    'unavailable',
    'refused',
    'bad-answer',
  ];
  test.each(problems)('AI problem %s ends FAILED with every ai field empty', async (problem) => {
    ai.answer = () => Promise.reject(new SlipAiError(problem));
    const id = await uploaded();
    await reader.idle();
    expect(await row(id)).toMatchObject({ status: 'FAILED', retryCount: 0, ...EMPTY });
    expect(ai.calls).toHaveLength(1);
  });

  test('30 seconds from PROCESSING ends FAILED', async () => {
    const clock = new AbortController();
    const timeout = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(clock.signal);
    const lines = collectLogs();
    holdAnswers();
    const id = await uploaded();
    await until(() => ai.calls.length === 1);
    expect(timeout.mock.calls).toEqual([[30_000]]);
    clock.abort(new DOMException('time is up', 'TimeoutError'));
    await reader.idle();
    expect(await row(id)).toMatchObject({ status: 'FAILED', ...EMPTY });
    expect(lines.join('\n')).toContain('timeout');
  });

  test('a category query that hangs also stops at 30 seconds and gives its place back', async () => {
    const clock = new AbortController();
    jest.spyOn(AbortSignal, 'timeout').mockReturnValue(clock.signal);
    const ids = [await waiting(1), await waiting(2)];
    let unlock = () => {};
    const lock = prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`LOCK TABLE "Category" IN ACCESS EXCLUSIVE MODE`;
        await reader.releaseStuck();
        await new Promise<void>((resolve) => (unlock = resolve));
      },
      { timeout: 20_000 },
    );
    try {
      await untilSomeoneWaits(prisma, 2);
      clock.abort(new DOMException('time is up', 'TimeoutError'));
      // ยังไม่ปล่อย lock ของตารางหมวด: งานต้องจบเองโดยไม่รอ query
      const waited = new Promise((resolve) => setTimeout(resolve, 3000, 'still waiting'));
      expect(await Promise.race([reader.idle().then(() => 'done'), waited])).toBe('done');
      for (const id of ids) expect(await row(id)).toMatchObject({ status: 'FAILED', ...EMPTY });
      expect(ai.calls).toHaveLength(0);
    } finally {
      unlock();
      await lock;
    }
    // ผู้ใช้คนเดิมใช้ช่องที่คืนมาได้ต่อ
    jest.restoreAllMocks();
    const next = await uploaded();
    await reader.idle();
    expect(await statusOf(next)).toBe('EXTRACTED');
  });

  test.each([
    ['not a slip', { isSlip: false }],
    ['no amount', { amount: null }],
    ['a date that does not exist', { day: 31, month: 2 }],
  ])('%s ends FAILED with every ai field empty', async (_name, change) => {
    ai.answer = () => ({ ...READABLE_SLIP, ...change });
    const id = await uploaded();
    await reader.idle();
    expect(await row(id)).toMatchObject({ status: 'FAILED', ...EMPTY });
  });
});

describe('places', () => {
  test('the fifth slip waits as UPLOADED and is read when a place frees', async () => {
    const [second, third] = [
      await signUpUser(app, 'b@mail.com'),
      await signUpUser(app, 'c@mail.com'),
    ];
    const release = holdAnswers();
    for (const as of [user, user, second, second]) await uploaded(as);
    await until(() => ai.calls.length === 4);
    const fifth = await uploaded(third);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(ai.calls).toHaveLength(4);
    expect(await statusOf(fifth)).toBe('UPLOADED');

    release(1);
    await until(() => ai.calls.length === 5);
    expect(await statusOf(fifth)).toBe('PROCESSING');
    // รูปย่อไม่ถูกถือไว้ระหว่างรอ โหลดใหม่ตอนถึงคิว
    expect(storage.getCalls).toBe(1);
  });

  test('a third slip of one user waits while another user is read', async () => {
    const other = await signUpUser(app, 'b@mail.com');
    const release = holdAnswers();
    await uploaded();
    await uploaded();
    const third = await uploaded();
    await uploaded(other);
    await until(() => ai.calls.length === 3);
    expect(await statusOf(third)).toBe('UPLOADED');
    release(1);
    await until(() => ai.calls.length === 4);
    expect(await statusOf(third)).toBe('PROCESSING');
  });

  test('waiting slips are read oldest first', async () => {
    const ids = [await waiting(2), await waiting(0), await waiting(1)];
    holdAnswers();
    await reader.releaseStuck();
    await until(() => ai.calls.length === 2);
    expect(await Promise.all(ids.map(statusOf))).toEqual(['UPLOADED', 'PROCESSING', 'PROCESSING']);
  });
});

describe('retry', () => {
  test('reads the stored file again and counts one', async () => {
    const id = await failed(1);
    const response = await retry(id);
    expect(response.status).toBe(200);
    expect(receiptSchema.strict().parse(response.body)).toMatchObject({ id, status: 'PROCESSING' });
    await reader.idle();
    expect(await row(id)).toMatchObject({ status: 'EXTRACTED', retryCount: 2 });
    expect(storage.getCalls).toBe(1);
  });

  test('two clicks count once', async () => {
    holdAnswers();
    const id = await failed();
    const responses = await Promise.all([retry(id), retry(id)]);
    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    await until(() => ai.calls.length === 1);
    expect(await row(id)).toMatchObject({ status: 'PROCESSING', retryCount: 1 });
  });

  test('the fourth is 400', async () => {
    const id = await failed(3);
    expectError(await retry(id), 400, 'ลองใหม่ครบ 3 ครั้งแล้ว กรุณากรอกเอง');
    expect(await row(id)).toMatchObject({ status: 'FAILED', retryCount: 3 });
    expect(ai.calls).toHaveLength(0);
  });

  test('no free place is 503 and costs nothing', async () => {
    const id = await failed();
    holdAnswers();
    await uploaded();
    await uploaded();
    expectError(await retry(id), 503, 'กำลังอ่านสลิปหลายใบอยู่ กรุณาลองใหม่อีกครั้ง');
    expect(await row(id)).toMatchObject({ status: 'FAILED', retryCount: 0 });
  });

  test('a slip that waits or is being read is returned unchanged even with no place', async () => {
    holdAnswers();
    const reading = await uploaded();
    await uploaded();
    const queued = await uploaded();
    await until(() => ai.calls.length === 2);
    expect((await retry(reading)).body).toMatchObject({ status: 'PROCESSING' });
    expect((await retry(queued)).body).toMatchObject({ status: 'UPLOADED' });
    expect((await row(reading)).retryCount).toBe(0);
  });

  test.each(['EXTRACTED', 'CONFIRMED'] as const)('%s is 409', async (status) => {
    const { id } = await records.receipt({ status });
    expect((await retry(id)).status).toBe(409);
    expect(await statusOf(id)).toBe(status);
  });

  test('slips of others and deleted ones are 404, ADMIN is 403', async () => {
    const id = await failed();
    expectError(await retry(id, await signUpUser(app, 'b@mail.com')), 404, 'ไม่พบสลิปนี้');
    expect((await retry(id, await loginAdmin(app))).status).toBe(403);
    await prisma.receipt.update({ where: { id }, data: { deletedAt: new Date() } });
    expectError(await retry(id), 404, 'ไม่พบสลิปนี้');
    expect(ai.calls).toHaveLength(0);
  });

  test('a late answer of the first try does not replace the second try', async () => {
    const release = holdAnswers({ 1: { ...READABLE_SLIP, amount: '1.00' } });
    const id = await uploaded();
    await until(() => ai.calls.length === 1);
    // รอบแรกถูกปลดจาก api อีกเครื่อง ส่วนเครื่องนี้ยังรอคำตอบอยู่
    await prisma.receipt.update({ where: { id }, data: { status: 'FAILED' } });
    await retry(id);
    await until(() => ai.calls.length === 2);
    release(1);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await row(id)).toMatchObject({ status: 'PROCESSING', aiAmount: null });
    release(2);
    await reader.idle();
    expect((await row(id)).aiAmount?.toFixed(2)).toBe('1250.00');
  });
});

describe('changes while reading', () => {
  test('deleted while reading stays deleted', async () => {
    const release = holdAnswers();
    const id = await uploaded();
    await until(() => ai.calls.length === 1);
    expect((await user.api.delete(`/receipts/${id}`)).status).toBe(204);
    release(1);
    await reader.idle();
    const saved = await row(id);
    expect(saved.deletedAt).not.toBeNull();
    expect(saved).toMatchObject({ status: 'PROCESSING', ...EMPTY });
  });

  test('category deleted while reading becomes null', async () => {
    ai.answer = async () => {
      const name = ai.calls[0]?.categories[0] ?? '';
      await prisma.category.updateMany({
        where: { userId: user.userId, name },
        data: { deletedAt: new Date() },
      });
      return READABLE_SLIP;
    };
    const id = await uploaded();
    await reader.idle();
    expect(await row(id)).toMatchObject({ status: 'EXTRACTED', aiCategoryId: null });
  });
});

describe('stuck slips', () => {
  const ago = (seconds: number) => new Date(Date.now() - seconds * 1000);
  const processing = async (seconds: number) =>
    (await records.receipt({ status: 'PROCESSING', updatedAt: ago(seconds) })).id;

  test('PROCESSING older than 60 s is FAILED, younger is left, UPLOADED is read', async () => {
    const [old, young, fresh] = [await processing(61), await processing(50), await waiting()];
    await reader.releaseStuck();
    await reader.idle();
    expect(await Promise.all([old, young, fresh].map(statusOf))).toEqual([
      'FAILED',
      'PROCESSING',
      'EXTRACTED',
    ]);
    expect(ai.calls).toHaveLength(1);
  });

  test('opening the list or a slip releases them at most once per 10 seconds', async () => {
    jest.setSystemTime(new Date(Date.parse(NOW) + 60_000));
    const first = await processing(61);
    await user.api.get('/receipts');
    await until(async () => (await statusOf(first)) === 'FAILED');

    const second = await processing(61);
    await user.api.get(`/receipts/${second}`);
    await reader.idle();
    expect(await statusOf(second)).toBe('PROCESSING');

    jest.setSystemTime(new Date(Date.now() + 10_000));
    await user.api.get(`/receipts/${second}`);
    await until(async () => (await statusOf(second)) === 'FAILED');
  });

  test('never throws when the database is down', async () => {
    const lines = collectLogs();
    jest.spyOn(prisma.receipt, 'findMany').mockRejectedValue(new Error('secret of the database'));
    await reader.releaseStuck();
    expect(lines).toHaveLength(1);
    expect(lines.join()).not.toContain('secret');
  });
});

describe('a stored image that cannot be used', () => {
  /** ใบแรกในคิวพัง ใบถัดไปต้องอ่านได้ และใบที่พังไม่ถูกอ่านซ้ำเอง */
  async function expectOnlyFirstFails(first: string, problem: string) {
    const lines = collectLogs();
    const next = await waiting(1);
    await reader.releaseStuck();
    await reader.idle();
    await reader.releaseStuck();
    await reader.idle();
    expect(await row(first)).toMatchObject({ status: 'FAILED', retryCount: 0, ...EMPTY });
    expect(await statusOf(next)).toBe('EXTRACTED');
    expect(ai.calls).toHaveLength(1);
    expect(storage.getCalls).toBe(2);
    expect(lines.filter((line) => line.includes(first))).toEqual([
      expect.stringContaining(problem),
    ]);
    expect(lines.join('\n')).not.toContain('secret-key');
  }

  test('a stored file that is gone', async () => {
    await expectOnlyFirstFails(await waiting(0, null), 'image-missing');
  });

  test('storage that is down', async () => {
    const id = await waiting(0);
    const { imageKey } = await row(id);
    const get = storage.get.bind(storage);
    jest.spyOn(storage, 'get').mockImplementation((key) => {
      const file = get(key);
      return key === imageKey
        ? file.then(() => Promise.reject(new StoredFileError('storage')))
        : file;
    });
    await expectOnlyFirstFails(id, 'storage');
  });

  test('a stored image that cannot be shrunk', async () => {
    const broken = slip.subarray(0, 40);
    await expectOnlyFirstFails(await waiting(0, broken), 'bad-image');
  });
});

test('a result that cannot be saved gives its place back and the slip is released later', async () => {
  const lines = collectLogs();
  ai.answer = () => {
    jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('ร้านทดสอบ 1250'));
    return READABLE_SLIP;
  };
  const id = await uploaded();
  await reader.idle();
  expect(await row(id)).toMatchObject({ status: 'PROCESSING', ...EMPTY });
  expect(lines.join('\n')).not.toContain('ร้านทดสอบ');

  // ช่องคืนแล้ว: ผู้ใช้คนเดิมอ่านพร้อมกันได้ครบ 2 ใบ
  ai.reset();
  holdAnswers();
  await uploaded();
  await uploaded();
  await until(() => ai.calls.length === 2);

  jest.setSystemTime(new Date(Date.now() + 61_000));
  await reader.releaseStuck();
  expect(await statusOf(id)).toBe('FAILED');
});

test('logs hold the slip id and problem only', async () => {
  const lines = collectLogs();
  const good = await uploaded();
  await reader.idle();
  ai.answer = () => Promise.reject(new SlipAiError('billing', 402));
  const bad = await uploaded();
  await reader.idle();

  expect(lines).toEqual([
    expect.stringMatching(new RegExp(`^Slip ${good}: ok, \\d+ ms, tokens 2700 in 300 out`)),
    expect.stringMatching(new RegExp(`^Slip ${bad}: billing, HTTP 402, \\d+ ms`)),
  ]);
  expect(lines.join('\n')).not.toMatch(/ร้านทดสอบ|1,?250|receipts\//);
});

test('closing the api cancels the request and leaves the slip to be released', async () => {
  const closingAi = new FakeSlipAi();
  let cancelled = false;
  closingAi.answer = (_call, signal) =>
    new Promise(() => signal.addEventListener('abort', () => (cancelled = true)));
  const closing = await createTestApp([], storage, closingAi);
  const id = await waiting();
  try {
    closing.get(SlipReader).start(id, user.userId, slip);
    await until(() => closingAi.calls.length === 1);
  } finally {
    await closing.close();
  }
  expect(cancelled).toBe(true);
  expect(await statusOf(id)).toBe('PROCESSING');
});
