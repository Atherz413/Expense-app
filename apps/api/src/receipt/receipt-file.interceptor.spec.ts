import { PassThrough } from 'node:stream';
import { type CallHandler, ConflictException, type ExecutionContext } from '@nestjs/common';
import { of } from 'rxjs';
import { ReceiptFileInterceptor } from './receipt-file.interceptor';

const next: CallHandler = { handle: () => of(null) };

function fakeRequest(userId = 'user') {
  const headers = {
    'content-type': 'multipart/form-data; boundary=x',
    'transfer-encoding': 'chunked',
  };
  return Object.assign(new PassThrough(), { headers, user: { id: userId } });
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
      (error: unknown) => (error instanceof ConflictException ? 'busy' : 'failed'),
    ),
    new Promise((resolve) => setTimeout(() => resolve('waiting'), 50)),
  ]);

const emptyForm = '--x--\r\n';

test('a user has at most three requests being read, others are not affected', async () => {
  const interceptor = new ReceiptFileInterceptor();
  const requests = [1, 2, 3].map(() => fakeRequest());
  const works = requests.map((request) => interceptor.intercept(contextOf(request), next));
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
