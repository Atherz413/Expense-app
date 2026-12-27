import childProcess from 'node:child_process';
import { randomUUID, randomUUIDv7 } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { type ApiError, RECEIPT_MAX_BYTES, receiptSchema } from '@expense/shared';
import request, { type Response } from 'supertest';
import { seedDefaultCategories } from '../prisma/seed/seed';
import { lockUser } from '../src/prisma/lock-user';
import { PrismaService } from '../src/prisma/prisma.service';
import { ReceiptFileInterceptor } from '../src/receipt/receipt-file.interceptor';
import { SlipReader } from '../src/receipt/slip-reader';
import { type Account, loginAdmin, loginUser, signUpUser } from './support/account';
import { createTestApp, fromIp } from './support/app';
import { freezeDate, unfreezeDate } from './support/clock';
import { FakeReceiptStorage } from './support/fake-receipt-storage';
import { untilSomeoneWaits } from './support/locks';
import { truncateAll } from './support/prisma';
import { createRecords } from './support/records';
import {
  animatedWebp,
  narrowPng,
  padTo,
  pngBomb,
  rotatedSlip,
  slipImage,
  withPngChunks,
} from './support/slip-images';

/** นับได้ว่าเปิด process ย่อรูปไหม (ยังเรียกตัวจริง) */
const resizeProcesses = () => jest.spyOn(childProcess, 'spawn');

const storage = new FakeReceiptStorage();
let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;
let records: ReturnType<typeof createRecords>;
let slip: Buffer;

beforeAll(async () => {
  freezeDate('2026-12-23T05:00:00Z');
  app = await createTestApp([], storage);
  prisma = app.get(PrismaService);
  slip = await slipImage();
});
afterAll(async () => {
  await app.close();
  unfreezeDate();
});
beforeEach(async () => {
  jest.setSystemTime(new Date('2026-12-23T05:00:00Z'));
  storage.reset();
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
  records = createRecords(prisma, user.userId);
});
afterEach(async () => {
  jest.restoreAllMocks();
  // งานอ่านเบื้องหลังที่ค้างอยู่ชนกับการล้างตารางของ test ถัดไป
  await app.get(SlipReader).idle();
});

type Upload = { id?: string; image?: Buffer; as?: Account; filename?: string; type?: string };

function upload({ id, image = slip, as = user, filename = 'slip.jpg', type }: Upload = {}) {
  const pending = as.api.post('/receipts');
  if (id !== undefined) void pending.field('id', id);
  return pending.attach('file', image, { filename, contentType: type ?? 'image/jpeg' });
}
const saved = (response: Response) => {
  expect(response.status).toBe(201);
  return receiptSchema.strict().parse(response.body);
};
function expectError(response: Response, status: number, message: string) {
  expect(response.body as ApiError).toMatchObject({ statusCode: status, message });
  expect(response.status).toBe(status);
}
const count = () => prisma.receipt.count();
const fillDay = (howMany: number, createdAt = new Date()) =>
  prisma.receipt.createMany({
    data: Array.from({ length: howMany }, () => ({
      userId: user.userId,
      imageKey: 'receipts/old.jpg',
      createdAt,
    })),
  });

const LIMIT_REACHED = 'อัปโหลดสลิปครบ 50 ใบของวันนี้แล้ว';

describe('a good slip', () => {
  test('is stored untouched and saved as UPLOADED', async () => {
    const receipt = saved(await upload());
    expect(receipt).toEqual({
      id: receipt.id,
      status: 'UPLOADED',
      amount: null,
      createdAt: expect.stringContaining('2026-12-23T05:00') as string,
      transactionId: null,
    });
    const imageKey = `receipts/${user.userId}/${receipt.id}.jpg`;
    expect([...storage.files]).toEqual([[imageKey, { body: slip, contentType: 'image/jpeg' }]]);
    expect(await prisma.receipt.findUniqueOrThrow({ where: { id: receipt.id } })).toMatchObject({
      userId: user.userId,
      imageKey,
      retryCount: 0,
    });
  });

  test('gets its extension from the bytes, not from the name or the declared type', async () => {
    const image = await slipImage('png');
    const { id } = saved(await upload({ image, filename: '../../etc/x.jpg' }));
    expect([...storage.files.keys()]).toEqual([`receipts/${user.userId}/${id}.png`]);
    expect([...storage.files.values()][0]?.contentType).toBe('image/png');
  });

  test('keeps the original bytes of a sideways photo', async () => {
    const image = await rotatedSlip();
    saved(await upload({ image }));
    expect([...storage.files.values()][0]?.body.equals(image)).toBe(true);
  });

  test('keeps every byte of a PNG whose extra chunks are left out for resizing', async () => {
    const image = withPngChunks(await slipImage('png'), pngBomb('iTXt', 2));
    saved(await upload({ image }));
    expect([...storage.files.values()][0]?.body.equals(image)).toBe(true);
  });

  test('may be exactly 5 MB', async () => {
    saved(await upload({ image: padTo(slip, RECEIPT_MAX_BYTES) }));
  });
});

describe('a bad file', () => {
  afterEach(async () => {
    expect(storage.putCalls).toBe(0);
    expect(await count()).toBe(0);
  });

  test('over 5 MB is 413', async () => {
    const response = await upload({ image: padTo(slip, RECEIPT_MAX_BYTES + 1) });
    expectError(response, 413, 'ไฟล์ใหญ่เกิน 5 MB');
  });

  test('of another type is 400 whatever it claims to be', async () => {
    const response = await upload({ image: Buffer.from('%PDF-1.7 not an image') });
    expectError(response, 400, 'ใช้ได้เฉพาะไฟล์ JPG, PNG หรือ WEBP');
  });

  test('that is missing is 400', async () => {
    expectError(await user.api.post('/receipts'), 400, 'กรุณาเลือกรูปสลิป');
    const onlyId = await user.api.post('/receipts').field('id', randomUUIDv7());
    expectError(onlyId, 400, 'กรุณาเลือกรูปสลิป');
  });

  test('sent twice or under another name is 400 in Thai', async () => {
    const two = await upload().attach('file', slip, 'b.jpg');
    expectError(two, 400, 'รูปแบบคำขอไม่ถูกต้อง');
    const other = await user.api.post('/receipts').attach('photo', slip, 'a.jpg');
    expectError(other, 400, 'รูปแบบคำขอไม่ถูกต้อง');
  });

  test('with an id that is not a UUID v7 is 400', async () => {
    for (const id of ['abc', randomUUID()]) {
      expect((await upload({ id })).status).toBe(400);
    }
  });
});

test('three users upload together, one slip is broken: the others are saved', async () => {
  const second = await signUpUser(app, 'second@mail.com');
  const third = await signUpUser(app, 'third@mail.com');
  const broken = (await slipImage('png')).subarray(0, 200);
  const responses = await Promise.all([
    upload({ image: broken }),
    upload({ as: second }),
    upload({ as: third }),
  ]);
  expect(responses.map((response) => response.status)).toEqual([400, 201, 201]);
  expect(await count()).toBe(2);
});

describe('sending the same id again', () => {
  test('returns the first slip, counts once and does not touch the image', async () => {
    const id = randomUUIDv7();
    const first = saved(await upload({ id }));
    const spawn = resizeProcesses();
    const second = saved(await upload({ id, image: Buffer.from('not even an image') }));
    // status เปลี่ยนได้ระหว่างนั้น เพราะอ่านเบื้องหลัง
    expect(second).toMatchObject({ id, createdAt: first.createdAt });
    expect(await count()).toBe(1);
    expect(storage.putCalls).toBe(1);
    expect(spawn).not.toHaveBeenCalled();
  });

  test('works even after the daily limit is reached', async () => {
    const id = randomUUIDv7();
    saved(await upload({ id }));
    await fillDay(49);
    expect(saved(await upload({ id })).id).toBe(id);
  });

  // สิทธิ์อัปโหลดอยู่ใน memory ของ api เครื่องเดียว DB จึงต้องกันซ้ำเองด้วย
  test('while another api instance saves it makes one slip', async () => {
    const id = randomUUIDv7();
    storage.afterPut = async () => {
      await records.receipt({ id });
    };
    expect(saved(await upload({ id })).id).toBe(id);
    expect(await count()).toBe(1);
  });

  test('is 404 when the slip was deleted or belongs to someone else', async () => {
    const deleted = await records.receipt({ deletedAt: new Date() });
    const other = await signUpUser(app, 'other@mail.com');
    const theirs = await createRecords(prisma, other.userId).receipt();
    for (const { id } of [deleted, theirs]) {
      expectError(await upload({ id }), 404, 'ไม่พบสลิปนี้');
    }
    expect(storage.putCalls).toBe(0);
  });

  test('two users racing for one id: one slip, the other gets 404', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    const id = randomUUIDv7();
    const responses = await Promise.all([upload({ id }), upload({ id, as: other })]);
    expect(responses.map((response) => response.status).sort()).toEqual([201, 404]);
    expect(await count()).toBe(1);
  });
});

describe('daily limit', () => {
  test('the 51st slip is 429 without reading the image or calling R2', async () => {
    await fillDay(49);
    saved(await upload());
    const spawn = resizeProcesses();
    storage.putCalls = 0;
    expectError(await upload(), 429, LIMIT_REACHED);
    expect(spawn).not.toHaveBeenCalled();
    expect(storage.putCalls).toBe(0);
  });

  test('counts deleted slips but not those of other users', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    await fillDay(50);
    await prisma.receipt.updateMany({ data: { deletedAt: new Date() } });
    expect((await upload()).status).toBe(429);
    saved(await upload({ as: other }));
  });

  test.each([
    ['2026-12-23T16:59:58Z', '2026-12-23T00:00:00Z', 429], // 23:59 ไทย กับ 07:00 ของวันเดียวกัน
    ['2026-12-23T17:00:01Z', '2026-12-23T16:59:59Z', 201], // 00:00 ไทย ขึ้นวันใหม่
    ['2026-12-23T23:59:00Z', '2026-12-23T17:00:00Z', 429], // 06:59 ไทย ยังวันเดียวกับ 00:00 ไทย
  ])('at %s with 50 slips from %s: %i', async (now, createdAt, status) => {
    await fillDay(50, new Date(createdAt));
    jest.setSystemTime(new Date(now));
    const account = await loginUser(app);
    expect((await upload({ as: account })).status).toBe(status);
  });

  test('five at once with one place left: one gets it and only one file is stored', async () => {
    await fillDay(49);
    const responses = await Promise.all(Array.from({ length: 5 }, () => upload()));
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses[0]).toBe(201);
    // ซ้อนกันได้ 409 ส่วนคำขอที่มาถึงหลังใบแรกจบได้ 429
    expect(statuses.slice(1).every((status) => status === 409 || status === 429)).toBe(true);
    expect(await count()).toBe(50);
    expect(storage.files.size).toBe(1);
  });

  test('is checked again when another api instance takes the last place meanwhile', async () => {
    await fillDay(49);
    storage.afterPut = async () => {
      await fillDay(1);
    };
    expectError(await upload(), 429, LIMIT_REACHED);
    expect(await count()).toBe(50);
  });

  test('a slip that waits past midnight belongs to the new day', async () => {
    jest.setSystemTime(new Date('2026-12-23T16:59:50Z'));
    user = await loginUser(app);
    await fillDay(49);
    let response: Promise<Response> | undefined;
    await prisma.$transaction(async (tx) => {
      await lockUser(tx, user.userId);
      await tx.receipt.create({
        data: { userId: user.userId, imageKey: 'x', createdAt: new Date() },
      });
      response = upload().then((result) => result);
      await untilSomeoneWaits(prisma);
      jest.setSystemTime(new Date('2026-12-23T17:00:05Z'));
    });
    const receipt = saved((await response)!);
    expect(receipt.createdAt).toMatch(/^2026-12-23T17:00/);
  });
});

const BUSY = 'กำลังอัปโหลดสลิปอีกใบอยู่ รอสักครู่แล้วลองใหม่';

describe('requests that are still sending their file', () => {
  const opened: http.ClientRequest[] = [];
  beforeAll(() => new Promise<void>((ready) => app.getHttpServer().listen(0, () => ready())));
  afterEach(() => opened.splice(0).forEach((request) => request.destroy()));

  /** ส่งแค่ต้นไฟล์แล้วค้างไว้ */
  function openUpload(as = user) {
    const { port } = app.getHttpServer().address() as AddressInfo;
    const request = http.request({
      port,
      method: 'POST',
      path: '/receipts',
      headers: {
        ...fromIp(`10.1.1.${opened.length + 1}`),
        authorization: `Bearer ${as.accessToken}`,
        'content-type': 'multipart/form-data; boundary=x',
      },
    });
    opened.push(request);
    const status = new Promise<number | undefined>((resolve) => {
      request.on('response', (response) => resolve(response.statusCode));
      request.on('error', () => resolve(undefined));
    });
    request.write('--x\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\n\r\n');
    const finish = (file: Buffer) =>
      request.end(Buffer.concat([file, Buffer.from('\r\n--x--\r\n')]));
    return { status, drop: () => request.destroy(), finish };
  }
  async function openThree() {
    const reading = jest.spyOn(ReceiptFileInterceptor.prototype, 'intercept');
    const uploads = [openUpload(), openUpload(), openUpload()];
    await until(() => reading.mock.calls.length === 3);
    return uploads;
  }
  async function until(done: () => boolean | Promise<boolean>) {
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (await done()) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error('Waited too long');
  }

  test('the fourth is 409 without waiting for its file, other users are not affected', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    await openThree();
    expect(await openUpload().status).toBe(409);
    expectError(await upload(), 409, BUSY);
    saved(await upload({ as: other }));
  });

  test('dropping the connections lets the user upload again', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const uploads = await openThree();
    uploads.forEach(({ drop }) => drop());
    await until(async () => (await upload()).status === 201);
    expect(await count()).toBe(1);
  });

  describe('upload slots for the whole api', () => {
    const FULL = 'มีคนอัปโหลดพร้อมกันมาก กรุณาลองใหม่อีกครั้ง';
    const users = (howMany: number) =>
      Promise.all(
        Array.from({ length: howMany }, (_, index) => signUpUser(app, `u${index}@mail.com`)),
      );

    /** ค้างทุกคำขอไว้ที่ R2 จนกว่าจะปล่อย */
    function holdR2() {
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      storage.afterPut = () => held;
      return () => {
        storage.afterPut = () => Promise.resolve();
        release();
      };
    }
    /** ผู้ใช้เหล่านี้ส่งรูปครบแล้วทุกคน และค้างอยู่ที่ R2 */
    async function stuckAtR2(accounts: Account[]) {
      const before = storage.putCalls;
      const responses = accounts.map((as) => upload({ as }).then((response) => response));
      await until(() => storage.putCalls === before + accounts.length);
      return responses;
    }
    /** มีช่องว่างครบ 10 ช่องพอดี */
    async function expectTenFreeSlots(accounts: Account[]) {
      const release = holdR2();
      const responses = await stuckAtR2(accounts.slice(0, 10));
      expect(await openUpload(accounts[10]).status).toBe(503);
      release();
      for (const response of await Promise.all(responses)) saved(response);
    }

    test('ten requests waiting for R2 fill them, the eleventh is 503 before its file is read', async () => {
      const accounts = await users(11);
      const release = holdR2();
      const responses = await stuckAtR2(accounts.slice(0, 10));
      // ส่งแค่ต้นไฟล์ก็ได้คำตอบทันที
      expect(await openUpload(accounts[10]).status).toBe(503);
      expectError(await upload({ as: accounts[10] }), 503, FULL);
      release();
      for (const response of await Promise.all(responses)) saved(response);
      saved(await upload({ as: accounts[10] }));
    }, 20_000);

    test('a user who leaves after sending the file keeps the slot until the work ends', async () => {
      const accounts = await users(11);
      const release = holdR2();
      const responses = await stuckAtR2(accounts.slice(0, 9));
      const leaving = openUpload(accounts[9]);
      const before = storage.putCalls;
      leaving.finish(slip);
      await until(() => storage.putCalls === before + 1);
      leaving.drop();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(await openUpload(accounts[10]).status).toBe(503);
      release();
      await Promise.all(responses);
      await until(async () => (await count()) === 10);
      await expectTenFreeSlots(accounts);
    }, 20_000);

    test('every way a request ends gives its slot back', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const accounts = await users(11);
      const [first, second, third, fourth] = accounts as [Account, Account, Account, Account];
      saved(await upload({ as: first }));
      expect((await upload({ as: first, image: Buffer.from('not an image') })).status).toBe(400);

      const release = holdR2();
      const [stuck] = await stuckAtR2([second]);
      expectError(await upload({ as: second }), 409, BUSY);
      release();
      saved((await stuck)!);

      await createRecords(prisma, third.userId).receipt();
      await prisma.receipt.createMany({
        data: Array.from({ length: 49 }, () => ({ userId: third.userId, imageKey: 'x' })),
      });
      expect((await upload({ as: third })).status).toBe(429);
      storage.state = 'down';
      expect((await upload({ as: fourth })).status).toBe(503);
      storage.state = 'ok';
      const dropped = openUpload(third);
      dropped.drop();
      await dropped.status;

      // ล้างลิมิตของคนที่ 3 ทุกคนจะได้ไปถึง R2
      await prisma.receipt.deleteMany();
      await expectTenFreeSlots(accounts);
    }, 20_000);
  });
});

describe('one upload at a time per user', () => {
  /** ส่งคำขอที่ค้างรอ R2 จนกว่าจะเรียก finish */
  async function uploadStuckInStorage(request: Upload = {}) {
    let finish = () => {};
    let pending: Promise<Response> | undefined;
    await new Promise<void>((stored) => {
      storage.afterPut = () => {
        storage.afterPut = () => Promise.resolve();
        stored();
        return new Promise((release) => (finish = release));
      };
      pending = upload(request).then((response) => response);
    });
    return {
      finish: () => {
        finish();
        return pending!;
      },
    };
  }

  test('the same id while the first is still working is 409, afterwards it is the same slip', async () => {
    const id = randomUUIDv7();
    const first = await uploadStuckInStorage({ id });
    expectError(await upload({ id }), 409, BUSY);
    const receipt = saved(await first.finish());
    const { createdAt } = receipt;
    expect(saved(await upload({ id }))).toMatchObject({ id, createdAt });
    expect(await count()).toBe(1);
    expect(storage.putCalls).toBe(1);
  });

  test('another image is 409 too, even with the daily limit reached', async () => {
    const first = await uploadStuckInStorage();
    await fillDay(50);
    expectError(await upload(), 409, BUSY);
    await first.finish();
  });

  test('a refused request does not free the place of the first one', async () => {
    const first = await uploadStuckInStorage();
    expect((await upload()).status).toBe(409);
    expect((await upload()).status).toBe(409);
    saved(await first.finish());
    saved(await upload());
  });

  test('other users are not affected', async () => {
    const other = await signUpUser(app, 'other@mail.com');
    const first = await uploadStuckInStorage();
    saved(await upload({ as: other }));
    saved(await first.finish());
  });

  test.each<[number, string, () => Promise<Upload | void>]>([
    [400, 'a broken image', () => Promise.resolve({ image: Buffer.from('not an image') })],
    [404, 'an id that was deleted', () => records.receipt({ deletedAt: new Date() })],
    [429, 'the daily limit', async () => void (await fillDay(50))],
    [
      503,
      'R2 being down',
      () => {
        storage.state = 'down';
        return Promise.resolve();
      },
    ],
    [
      503,
      'missing R2 settings',
      () => {
        storage.state = 'unconfigured';
        return Promise.resolve();
      },
    ],
    [
      500,
      'a database error',
      () => {
        jest.spyOn(Logger.prototype, 'warn').mockImplementation();
        jest.spyOn(Logger.prototype, 'error').mockImplementation();
        jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('connection lost'));
        return Promise.resolve();
      },
    ],
  ])('after %i (%s) the user can upload again', async (status, _name, arrange) => {
    const { id, image } = (await arrange()) ?? {};
    expect((await upload({ id, image })).status).toBe(status);
    storage.state = 'ok';
    await prisma.receipt.deleteMany();
    saved(await upload());
  });
});

describe('an image that stops the resize process', () => {
  const WAIT = 'รูปก่อนหน้าเปิดไม่ได้ กรุณารอ 1 นาทีแล้วลองใหม่';
  const UNREADABLE = 'เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่';
  const realSpawn = childProcess.spawn;
  /** ให้ process ย่อรูปตัวถัดไปรันคำสั่งนี้แทน (options เดิมของ api) */
  function nextResizeRuns(command: string, args: string[]) {
    jest
      .spyOn(childProcess, 'spawn')
      .mockImplementationOnce(((_command: string, _args: string[], options: object) =>
        realSpawn(command, args, options)) as typeof childProcess.spawn);
  }

  test.each([
    ['a narrow PNG that needs too much memory', narrowPng],
    ['a WEBP with 100,000 frames that takes too long', () => animatedWebp(100_000)],
  ])(
    '%s: 400, the api goes on and other users can upload',
    async (_name, makeImage) => {
      const other = await signUpUser(app, 'other@mail.com');
      expectError(await upload({ image: await makeImage() }), 400, UNREADABLE);
      saved(await upload({ as: other }));
      expect((await user.api.get('/transactions')).status).toBe(200);
      expect(await count()).toBe(1);
    },
    20_000,
  );

  test('the user waits a minute without the file being read, then may upload again', async () => {
    expectError(await upload({ image: await narrowPng() }), 400, UNREADABLE);
    const reading = jest.spyOn(ReceiptFileInterceptor.prototype, 'intercept');
    expectError(await upload(), 429, WAIT);
    jest.setSystemTime(new Date(Date.now() + 59_000));
    user = await loginUser(app);
    expectError(await upload(), 429, WAIT);
    expect(reading).not.toHaveBeenCalled();
    jest.setSystemTime(new Date(Date.now() + 2_000));
    saved(await upload());
  });

  test('a request already sending its file when the wait starts is refused too', async () => {
    const server = app.getHttpServer();
    // test ก่อนหน้าอาจเปิดไว้แล้ว
    if (!server.listening) await new Promise<void>((ready) => server.listen(0, () => ready()));
    const { port } = server.address() as AddressInfo;
    const reading = jest.spyOn(ReceiptFileInterceptor.prototype, 'intercept');
    const slow = http.request({
      port,
      method: 'POST',
      path: '/receipts',
      headers: {
        ...fromIp('10.1.2.1'),
        authorization: `Bearer ${user.accessToken}`,
        'content-type': 'multipart/form-data; boundary=x',
      },
    });
    const status = new Promise<number | undefined>((resolve) => {
      slow.on('response', (response) => {
        let body = '';
        response.on('data', (chunk: Buffer) => (body += chunk.toString()));
        response.on('end', () => {
          expect((JSON.parse(body) as ApiError).message).toBe(WAIT);
          resolve(response.statusCode);
        });
      });
    });
    slow.write('--x\r\nContent-Disposition: form-data; name="file"; filename="a.jpg"\r\n\r\n');
    // ผ่านด่านช่วงรอแล้ว กำลังอ่านไฟล์
    while (reading.mock.calls.length === 0) await new Promise((resolve) => setTimeout(resolve, 10));

    expectError(await upload({ image: await narrowPng() }), 400, UNREADABLE);
    const spawn = resizeProcesses();
    slow.end(Buffer.concat([slip, Buffer.from('\r\n--x--\r\n')]));
    expect(await status).toBe(429);
    expect(spawn).not.toHaveBeenCalled();
  });

  test('a process that fails slowly with a plain error also means waiting', async () => {
    nextResizeRuns(process.execPath, ['-e', 'setTimeout(() => process.exit(10), 1100)']);
    expectError(await upload(), 400, UNREADABLE);
    expectError(await upload(), 429, WAIT);
  });

  test('a process that crashes by itself also means waiting', async () => {
    nextResizeRuns(process.execPath, ['-e', 'process.kill(process.pid, "SIGSEGV")']);
    expectError(await upload(), 400, UNREADABLE);
    expectError(await upload(), 429, WAIT);
  });

  test('a plain broken image does not mean waiting', async () => {
    const cut = (await slipImage('png')).subarray(0, 300);
    expectError(await upload({ image: cut }), 400, UNREADABLE);
    saved(await upload());
  });

  test('when the process cannot be started it is 503, logged, and nobody waits', async () => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    nextResizeRuns('/no/such/node', []);
    expectError(await upload(), 503, 'ย่อรูปไม่ได้ชั่วคราว กรุณาลองใหม่ภายหลัง');
    expect(logged.mock.calls.join()).toContain('Resize process failed to start');
    expect(await count()).toBe(0);
    saved(await upload());
  });
});

describe('when R2 fails', () => {
  test.each(['unconfigured', 'down'] as const)(
    '(%s) it is 503, nothing is counted',
    async (state) => {
      storage.state = state;
      const response = await upload();
      expect(response.status).toBe(503);
      expect(await count()).toBe(0);
    },
  );

  test('missing settings are noticed before the image is read', async () => {
    storage.state = 'unconfigured';
    const spawn = resizeProcesses();
    await upload();
    expect(spawn).not.toHaveBeenCalled();
  });

  test('the rest of the api works without R2 settings', async () => {
    const plain = await createTestApp();
    try {
      const account = await loginUser(plain);
      expectError(await upload({ as: account }), 503, 'ที่เก็บรูปใช้งานไม่ได้ชั่วคราว กรุณาลองใหม่ภายหลัง');
      expect((await account.api.get('/transactions')).status).toBe(200);
      expect((await account.api.get('/dashboard/badges')).status).toBe(200);
    } finally {
      await plain.close();
    }
  });

  test('no lock is held while waiting for R2', async () => {
    let finish = () => {};
    const stored = new Promise<void>((resolve) => {
      storage.afterPut = () => {
        resolve();
        return new Promise((release) => (finish = release));
      };
    });
    const pending = upload().then((response) => response);
    await stored;
    const channel = await user.api.post('/payment-channels', { name: 'KBank' });
    expect(channel.status).toBe(201);
    finish();
    saved(await pending);
  });
});

describe('when the database fails after R2 succeeded', () => {
  test('it is 500, the file stays and is logged, and the same id finishes the job', async () => {
    const id = randomUUIDv7();
    const imageKey = `receipts/${user.userId}/${id}.jpg`;
    const logged = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    storage.afterPut = () => {
      jest.spyOn(prisma, '$transaction').mockRejectedValueOnce(new Error('connection lost'));
      return Promise.resolve();
    };
    expect((await upload({ id })).status).toBe(500);
    expect(await count()).toBe(0);
    expect(logged.mock.calls.join()).toContain(imageKey);

    storage.afterPut = () => Promise.resolve();
    const another = await slipImage('jpeg', { color: '#dc2626' });
    expect(saved(await upload({ id, image: another })).id).toBe(id);
    expect(storage.files.get(imageKey)?.body.equals(slip)).toBe(true);
    expect(await count()).toBe(1);
  });
});

test('only a signed-in USER may upload', async () => {
  const admin = await loginAdmin(app);
  expect((await upload({ as: admin })).status).toBe(403);
  const anonymous = await request(app.getHttpServer())
    .post('/receipts')
    .set(fromIp('10.1.0.9'))
    .attach('file', slip, 'slip.jpg');
  expect(anonymous.status).toBe(401);
  expect(storage.putCalls).toBe(0);
});

test('Swagger shows a file field and does not fill in an id', async () => {
  const response = await request(app.getHttpServer()).get('/docs-json').set(fromIp('10.1.0.10'));
  const { paths } = response.body as {
    paths: Record<
      string,
      { post: { requestBody: { content: Record<string, { schema: unknown }> } } }
    >;
  };
  const content = paths['/receipts']?.post.requestBody.content ?? {};
  expect(Object.keys(content)).toEqual(['multipart/form-data']);
  expect(content['multipart/form-data']?.schema).toMatchObject({
    required: ['file'],
    properties: { file: { type: 'string', format: 'binary' }, id: { type: 'string' } },
  });
  expect(JSON.stringify(content)).not.toContain('example');
});
