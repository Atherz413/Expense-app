import { PassThrough } from 'node:stream';
import {
  type CallHandler,
  ConflictException,
  type ExecutionContext,
  ServiceUnavailableException,
} from '@nestjs/common';
import { of, Subject } from 'rxjs';
import { ReceiptFileInterceptor } from './receipt-file.interceptor';

const next: CallHandler = { handle: () => of(null) };

/** ปิดหลังจบแต่ละ test ไม่งั้นตัวจับเวลา 60 วินาทีของคำขอที่ยังอ่านไม่จบค้าง แล้ว Jest ปิด process ไม่ได้ */
const opened: PassThrough[] = [];
afterEach(() => {
  for (const request of opened.splice(0)) request.destroy();
});

function fakeRequest(userId = 'user') {
  const headers = {
    'content-type': 'multipart/form-data; boundary=x',
    'transfer-encoding': 'chunked',
  };
  const request = Object.assign(new PassThrough(), { headers, user: { id: userId } });
  opened.push(request);
  return request;
}
const contextOf = (request: unknown) =>
  ({
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
  }) as unknown as ExecutionContext;

/** ผลของคำขอ หรือ 'waiting' ถ้ายังไม่จบ */
const outcome = (work: Promise<unknown>) =>
  Promise.race([
    work.then(
      () => 'read',
      (error: unknown) =>
        error instanceof ConflictException
          ? 'busy'
          : error instanceof ServiceUnavailableException
            ? 'full'
            : 'failed',
    ),
    new Promise((resolve) => setTimeout(() => resolve('waiting'), 50)),
  ]);

const emptyForm = '--x--\r\n';

test('a user has at most three requests being read, others are not affected', async () => {
  const interceptor = new ReceiptFileInterceptor();
  const requests = [1, 2, 3].map(() => fakeRequest());
  const works = requests.map((request) => interceptor.intercept(contextOf(request), next));
  // สองคำขอหลังไม่จบใน test นี้ และได้ error ตอนถูกปิดท้าย test
  for (const work of works) work.catch(() => undefined);
  expect(await outcome(interceptor.intercept(contextOf(fakeRequest()), next))).toBe('busy');
  expect(await outcome(interceptor.intercept(contextOf(fakeRequest('other')), next))).toBe(
    'waiting',
  );

  requests[0]!.end(emptyForm);
  expect(await outcome(works[0]!)).toBe('read');
  // ว่าง 1 ที่ ไม่ใช่ทั้งหมด
  expect(await outcome(interceptor.intercept(contextOf(fakeRequest()), next))).toBe('waiting');
  expect(await outcome(interceptor.intercept(contextOf(fakeRequest()), next))).toBe('busy');
});

test('a dropped connection or a broken form gives the place back', async () => {
  const interceptor = new ReceiptFileInterceptor();
  for (let round = 0; round < 5; round++) {
    const dropped = fakeRequest();
    const work = outcome(interceptor.intercept(contextOf(dropped), next));
    dropped.destroy();
    expect(await work).toBe('failed');

    const broken = Object.assign(fakeRequest(), {
      headers: { 'content-type': 'multipart/form-data', 'transfer-encoding': 'chunked' },
    });
    expect(await outcome(interceptor.intercept(contextOf(broken), next))).toBe('failed');
  }
});

// multer เริ่มฟังหลังตรวจ token ถ้าสายหลุดไปก่อนจะไม่มี event ให้จบ Nest จัดการให้ ถ้าวันหนึ่งเลิกทำ สิทธิ์จะค้างถาวร
test('a connection dropped before reading starts does not keep a place', async () => {
  const interceptor = new ReceiptFileInterceptor();
  for (let round = 0; round < 5; round++) {
    const gone = fakeRequest();
    gone.destroy();
    await new Promise((resolve) => gone.once('close', resolve));
    expect(await outcome(interceptor.intercept(contextOf(gone), next))).toBe('failed');
  }
});

describe('upload slots for the whole api', () => {
  /** งานของ handler ที่ test สั่งให้จบเองได้ */
  function work() {
    const done = new Subject<null>();
    return { next: { handle: () => done.asObservable() } as CallHandler, done };
  }
  /** อ่านไฟล์จบแล้ว แต่งานใน api ยังไม่จบ */
  async function readAndKeepWorking(interceptor: ReceiptFileInterceptor, userId: string) {
    const request = fakeRequest(userId);
    const { next, done } = work();
    const reading = interceptor.intercept(contextOf(request), next);
    request.end(emptyForm);
    const result = await reading;
    const errors: unknown[] = [];
    result.subscribe({ error: (error: unknown) => errors.push(error) });
    return { done, errors };
  }
  const tenUsers = (interceptor: ReceiptFileInterceptor) =>
    Promise.all(
      Array.from({ length: 10 }, (_, index) => readAndKeepWorking(interceptor, `user${index}`)),
    );

  test('ten requests keep their slot after reading until their work ends', async () => {
    const interceptor = new ReceiptFileInterceptor();
    const working = await tenUsers(interceptor);
    const eleventh = fakeRequest('user10');
    expect(await outcome(interceptor.intercept(contextOf(eleventh), next))).toBe('full');
    // ไม่ได้อ่านไฟล์เลย
    expect(eleventh.readableFlowing).toBeNull();

    working[0]!.done.complete();
    expect(await outcome(interceptor.intercept(contextOf(fakeRequest('user10')), next))).toBe(
      'waiting',
    );
  });

  test('work that fails also gives its slot back', async () => {
    const interceptor = new ReceiptFileInterceptor();
    const working = await tenUsers(interceptor);
    working[3]!.done.error(new Error('R2 is down'));
    expect(working[3]!.errors).toHaveLength(1);
    expect(await outcome(interceptor.intercept(contextOf(fakeRequest('user10')), next))).toBe(
      'waiting',
    );
  });

  test('a refused request does not take or free a slot', async () => {
    const interceptor = new ReceiptFileInterceptor();
    await tenUsers(interceptor);
    for (let round = 0; round < 3; round++) {
      expect(await outcome(interceptor.intercept(contextOf(fakeRequest('user10')), next))).toBe(
        'full',
      );
    }
  });

  test('a file not received within 60 seconds is cut off and its slot freed', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const interceptor = new ReceiptFileInterceptor();
    const slow = fakeRequest('slow');
    const reading = interceptor.intercept(contextOf(slow), next).catch((error: unknown) => error);
    jest.advanceTimersByTime(59_999);
    expect(slow.destroyed).toBe(false);
    jest.advanceTimersByTime(1);
    jest.useRealTimers();
    expect(slow.destroyed).toBe(true);
    expect(await reading).toBeInstanceOf(Error);
    await tenUsers(interceptor);
  });

  test('the 60 seconds stop once the file has been read', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const interceptor = new ReceiptFileInterceptor();
    const request = fakeRequest();
    const reading = interceptor.intercept(contextOf(request), work().next);
    request.end(emptyForm);
    await reading;
    const cut = jest.spyOn(request, 'destroy');
    jest.advanceTimersByTime(120_000);
    jest.useRealTimers();
    expect(cut).not.toHaveBeenCalled();
  });
});
