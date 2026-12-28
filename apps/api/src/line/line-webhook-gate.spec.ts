import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type IncomingHttpHeaders, request, type Server } from 'node:http';
import { type AddressInfo, connect } from 'node:net';
import { join } from 'node:path';

const GATE = join(__dirname, '../../scripts/line-webhook-gate.mjs');
const WEBHOOK = '/line/webhook';
const LIMIT = 100 * 1024;

type Received = { method?: string; url?: string; headers: IncomingHttpHeaders; body: string };
let received: Received[] = [];
let apiStatus = 200;
let api: Server;
let gate: ChildProcess;
let gatePort: number;

beforeAll(async () => {
  api = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString();
      received.push({ method: req.method, url: req.url, headers: req.headers, body });
      res.writeHead(apiStatus, { 'x-powered-by': 'secret' }).end('ข้อความจาก api');
    });
  }).listen(0, '127.0.0.1');
  await once(api, 'listening');
  const { port } = api.address() as AddressInfo;
  gate = spawn(process.execPath, [GATE], {
    env: { GATE_PORT: '0', GATE_API_URL: `http://127.0.0.1:${port}` },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const [line] = (await once(gate.stdout!, 'data')) as [Buffer];
  gatePort = Number(/:(\d+)/.exec(line.toString())?.[1]);
});
afterAll(async () => {
  gate.kill();
  await once(gate, 'exit');
  api.close();
});
beforeEach(() => {
  received = [];
  apiStatus = 200;
});

type Options = { method?: string; body?: string | Buffer; headers?: Record<string, string> };
/** ส่ง path ตามที่เขียน ไม่ให้ตัวช่วยจัดรูปแบบก่อน */
function send(path: string, { method = 'POST', body = '{}', headers = {} }: Options = {}) {
  return new Promise<{ status?: number; headers: IncomingHttpHeaders; body: string }>(
    (resolve, reject) => {
      const req = request(
        { host: '127.0.0.1', port: gatePort, path, method, headers, agent: false },
        (res) => {
          let text = '';
          res.on('data', (chunk: Buffer) => (text += chunk.toString()));
          res.on('end', () =>
            resolve({ status: res.statusCode, headers: res.headers, body: text }),
          );
        },
      );
      req.on('error', reject);
      req.end(['POST', 'PUT', 'PATCH'].includes(method) ? body : undefined);
    },
  );
}

test('passes the exact body and the signature, and nothing else about the caller', async () => {
  const body = '{"events":[],"note":"ภาษาไทย 🎉"}';
  const { status } = await send(WEBHOOK, {
    body,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'x-line-signature': 'abc=',
      'x-forwarded-for': '1.2.3.4',
      authorization: 'Bearer x',
      cookie: 'a=b',
    },
  });
  expect(status).toBe(200);
  expect(received).toHaveLength(1);
  const [call] = received;
  expect(call).toMatchObject({ method: 'POST', url: WEBHOOK, body });
  expect(call?.headers['x-line-signature']).toBe('abc=');
  for (const name of ['x-forwarded-for', 'authorization', 'cookie']) {
    expect(call?.headers[name]).toBeUndefined();
  }
});

test.each([401, 500])('LINE sees the %i of the api, but not its body or headers', async (code) => {
  apiStatus = code;
  const { status, headers, body } = await send(WEBHOOK);
  expect(status).toBe(code);
  expect(body).toBe('');
  expect(headers['x-powered-by']).toBeUndefined();
});

test.each([
  '/',
  '/docs',
  '/docs-json',
  '/auth/login',
  '/line/link',
  '/line/link-code',
  '//',
  '//line/webhook',
  '/line//webhook',
  '/line/webhook/',
  '/line/webhook/..',
  '/line/webhook/../link',
  '/line/webhook/../../docs',
  '/line/./webhook',
  '/docs/../line/webhook',
  '/line%2Fwebhook',
  '/line/webhook%2F..%2F..%2Fdocs',
  '/%2e%2e/docs',
  '/line/webhook%00',
  '/line/webhook?x=1',
  '/line/webhook?',
  '/line/webhook;x',
  '/line\\webhook',
  '/LINE/webhook',
  '*',
  'http://127.0.0.1:4000/docs',
  'http://127.0.0.1:4000/line/webhook',
])('POST %s never reaches the api', async (path) => {
  expect((await send(path)).status).toBe(404);
  expect(received).toEqual([]);
});

test.each(['GET', 'HEAD', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'TRACE'])(
  '%s on the webhook never reaches the api',
  async (method) => {
    expect((await send(WEBHOOK, { method })).status).toBe(404);
    expect(received).toEqual([]);
  },
);

test('CONNECT and upgrade requests never reach the api', async () => {
  for (const head of [
    'CONNECT 127.0.0.1:4000 HTTP/1.1\r\nHost: x\r\n\r\n',
    `GET ${WEBHOOK} HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`,
  ]) {
    const socket = connect(gatePort, '127.0.0.1');
    let reply = '';
    socket.on('data', (chunk) => {
      reply += chunk.toString();
      socket.end();
    });
    socket.write(head);
    await once(socket, 'close');
    expect(reply).not.toMatch(/^HTTP\/1\.1 [12]/);
  }
  expect(received).toEqual([]);
});

test('a body at the limit passes, one byte more does not', async () => {
  expect((await send(WEBHOOK, { body: 'x'.repeat(LIMIT) })).status).toBe(200);
  expect(received[0]?.body).toHaveLength(LIMIT);
  received = [];
  expect((await send(WEBHOOK, { body: 'x'.repeat(LIMIT + 1) })).status).toBe(413);
  expect(received).toEqual([]);
});

test('a big body without a declared size is stopped too', async () => {
  const headers = { 'transfer-encoding': 'chunked' };
  expect((await send(WEBHOOK, { body: 'x'.repeat(LIMIT + 1), headers })).status).toBe(413);
  expect(received).toEqual([]);
});
