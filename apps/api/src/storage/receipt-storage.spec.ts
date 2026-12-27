import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { RECEIPT_MAX_BYTES } from '@expense/shared';
import { ReceiptStorage, StoredFileError } from './receipt-storage';
import { readR2Settings } from './r2-settings';

/** SDK จริงกับ HTTP server ในเครื่อง ดูว่าส่งอะไรออกไปบ้าง ไม่ยิง R2 จริง */
const SECRET = 'test-secret-access-key';
const KEY = 'receipts/user/receipt.jpg';

type Received = Pick<IncomingMessage, 'method' | 'url' | 'headers'> & { body: Buffer };

let server: Server;
let received: Received[];
let respond: (response: ServerResponse) => void;
let logged: string[];

beforeEach(async () => {
  received = [];
  logged = [];
  respond = (response) => response.writeHead(200, { etag: '"x"' }).end();
  for (const level of ['log', 'warn', 'error'] as const) {
    jest.spyOn(Logger.prototype, level).mockImplementation((...args: unknown[]) => {
      logged.push(args.map(String).join(' '));
    });
  }
  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const { method, url, headers } = request;
      received.push({ method, url, headers, body: Buffer.concat(chunks) });
      respond(response);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
});
afterEach(async () => {
  jest.restoreAllMocks();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const createStorage = (timeoutMs = 5_000) =>
  new ReceiptStorage({
    endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    accessKeyId: 'test-access-key-id',
    secretAccessKey: SECRET,
    bucket: 'slips',
    timeoutMs,
  });
const put = (storage = createStorage()) => storage.put(KEY, Buffer.from('image'), 'image/jpeg');

const respondError = (status: number, code: string) => (response: ServerResponse) =>
  response
    .writeHead(status, { 'content-type': 'application/xml' })
    .end(`<Error><Code>${code}</Code><Message>key test-access-key-id</Message></Error>`);

describe('put', () => {
  test('sends the bytes once, without overwriting and without a checksum R2 does not document', async () => {
    await put();
    expect(received).toHaveLength(1);
    const [request] = received;
    expect(request).toMatchObject({ method: 'PUT', body: Buffer.from('image') });
    expect(request?.url).toContain(KEY);
    expect(request?.headers).toMatchObject({ 'if-none-match': '*', 'content-type': 'image/jpeg' });
    expect(Object.keys(request?.headers ?? {}).join()).not.toMatch(/checksum|trailer/);
  });

  test('a file that is already there counts as stored', async () => {
    respond = respondError(412, 'PreconditionFailed');
    await expect(put()).resolves.toBeUndefined();
    expect(received).toHaveLength(1);
  });

  test.each([
    [403, 'SignatureDoesNotMatch'],
    [404, 'NoSuchBucket'],
    [503, 'ServiceUnavailable'],
  ])('%i from R2 is a 503 and the log names only the error', async (status, code) => {
    respond = respondError(status, code);
    await expect(put()).rejects.toThrow(ServiceUnavailableException);
    expect(logged.join('\n')).toContain(`${code} ${status}`);
    expect(logged.join('\n')).not.toMatch(/test-access-key-id|test-secret|Signature=/);
  });

  test('gives up when R2 does not answer in time', async () => {
    respond = () => undefined;
    const startedAt = Date.now();
    await expect(put(createStorage(300))).rejects.toThrow(ServiceUnavailableException);
    expect(Date.now() - startedAt).toBeLessThan(2_000);
  });

  test('gives up when R2 cannot be reached', async () => {
    const storage = createStorage();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await expect(put(storage)).rejects.toThrow(ServiceUnavailableException);
    server = createServer().listen(0, '127.0.0.1');
  });
});

describe('get', () => {
  const get = (storage = createStorage(), signal = new AbortController().signal) =>
    storage.get(KEY, signal);
  const problemOf = async (reading: Promise<unknown>) => {
    const error: unknown = await reading.catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(StoredFileError);
    return (error as StoredFileError).problem;
  };

  test('returns the stored bytes', async () => {
    const file = Buffer.alloc(RECEIPT_MAX_BYTES, 7);
    respond = (response) => response.writeHead(200).end(file);
    expect((await get()).equals(file)).toBe(true);
    expect(received[0]).toMatchObject({ method: 'GET' });
    expect(received[0]?.url).toContain(KEY);
    expect(logged).toEqual([]);
  });

  test('tells a missing file from storage being down', async () => {
    respond = respondError(404, 'NoSuchKey');
    expect(await problemOf(get())).toBe('image-missing');
    expect(received).toHaveLength(1);
    respond = respondError(404, 'NoSuchBucket');
    expect(await problemOf(get())).toBe('storage');
    respond = respondError(403, 'AccessDenied');
    expect(await problemOf(get())).toBe('storage');
    respond = respondError(500, 'InternalError');
    expect(await problemOf(get())).toBe('storage');
    expect(await problemOf(get(new ReceiptStorage(null)))).toBe('storage');
  });

  test.each([true, false])('stops at 5 MB (size announced: %s)', async (announced) => {
    const file = Buffer.alloc(RECEIPT_MAX_BYTES + 1);
    respond = (response) => {
      if (announced) response.setHeader('content-length', file.length);
      response.writeHead(200).end(file);
    };
    expect(await problemOf(get())).toBe('storage');
  });

  test.each([
    ['before answering', () => undefined],
    ['halfway through the file', (response: ServerResponse) => response.writeHead(200).write('x')],
  ])('gives up when storage hangs %s', async (_when, hang) => {
    respond = hang;
    expect(await problemOf(get(createStorage(100)))).toBe('storage');
    expect(await problemOf(get(undefined, AbortSignal.timeout(100)))).toBe('storage');
  });

  test('logs no key, URL or file location', async () => {
    respond = respondError(403, 'AccessDenied');
    await problemOf(get());
    expect(logged).toEqual([expect.stringContaining('R2 get failed: AccessDenied 403')]);
    expect(logged.join()).not.toMatch(/receipts|test-access-key-id|127\.0\.0\.1/);
  });
});

describe('createViewUrl', () => {
  test('signs a link that lasts 10 minutes without calling R2', async () => {
    const before = Date.now();
    const { url, expiresAt } = await createStorage().createViewUrl(KEY);
    const query = new URL(url).searchParams;
    expect(new URL(url).pathname).toContain(KEY);
    expect(query.get('X-Amz-Expires')).toBe('600');
    expect(query.get('X-Amz-Signature')).toBeTruthy();
    expect(query.has('x-amz-checksum-mode')).toBe(false);
    // รูปสลิปต้องไม่ค้างใน cache ของเบราว์เซอร์หลัง logout
    expect(query.get('response-cache-control')).toBe('private, no-store');
    expect(url).not.toContain(SECRET);
    // URL ปัดเวลาเป็นวินาที expiresAt จึงต้องไม่ช้ากว่าเวลาหมดอายุจริง
    expect(expiresAt.getTime()).toBeGreaterThan(before + 598_000);
    expect(expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 600_000);
    expect(received).toHaveLength(0);
    expect(logged).toEqual([]);
  });
});

describe('settings', () => {
  const env = {
    R2_ACCOUNT_ID: 'account',
    R2_ACCESS_KEY_ID: 'key-id-value',
    R2_SECRET_ACCESS_KEY: SECRET,
    R2_BUCKET: 'slips',
  };
  const read = (override: Partial<Record<keyof typeof env, string | undefined>> = {}) =>
    readR2Settings({ ...env, ...override });

  test('points at the account', () => {
    expect(read()).toMatchObject({
      endpoint: 'https://account.r2.cloudflarestorage.com',
      bucket: 'slips',
      timeoutMs: 15_000,
    });
    expect(logged).toEqual([]);
  });

  test.each(Object.keys(env) as (keyof typeof env)[])(
    'without %s storage is off and the log names it',
    async (name) => {
      for (const value of [undefined, '', '  ']) {
        logged = [];
        const storage = new ReceiptStorage(read({ [name]: value }));
        expect(logged).toEqual([expect.stringContaining(`R2 storage disabled, missing: ${name}`)]);
        expect(logged.join()).not.toMatch(/key-id-value|test-secret/);
        expect(() => storage.assertAvailable()).toThrow(ServiceUnavailableException);
        await expect(put(storage)).rejects.toThrow(ServiceUnavailableException);
        await expect(storage.createViewUrl(KEY)).rejects.toThrow(ServiceUnavailableException);
      }
    },
  );

  test('a badly typed account id does not stop the api from starting', async () => {
    const storage = new ReceiptStorage(read({ R2_ACCOUNT_ID: 'my account' }));
    await expect(put(storage)).rejects.toThrow(ServiceUnavailableException);
    expect(logged.join()).not.toContain('my account');
  });
});
