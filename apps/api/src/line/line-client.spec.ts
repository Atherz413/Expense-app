import { createHmac } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { LineClient, LineError, type LineMessage } from './line-client';
import { readLineSettings } from './line-settings';

/** client จริงกับ fetch ปลอม ดูว่าส่งอะไรออกไปบ้าง ไม่ยิง LINE จริง */
const SECRET = 'test-channel-secret';
const TOKEN = 'test-channel-token';
const LINE_USER = `U${'a'.repeat(32)}`;
const PRIVATE_TEXT = 'ค่าไฟ บ้านของฉัน';
const KEY = '123e4567-e89b-52d3-a456-426614174000';
const settings = { channelSecret: SECRET, accessToken: TOKEN, basicId: '@123abcde' };
const message: LineMessage = { text: PRIVATE_TEXT, url: 'http://localhost:3000/recurring/1' };

type Sent = { url: string; method?: string; headers: Headers; body: string | undefined };
type Answer = (signal: AbortSignal) => Response | Promise<Response>;
let sent: Sent[];
let answers: Answer[];
let printed: string[];

const fakeFetch: typeof fetch = async (url, init) => {
  sent.push({
    url: url instanceof Request ? url.url : url.toString(),
    method: init?.method,
    headers: new Headers(init?.headers),
    body: init?.body as string | undefined,
  });
  const answer = answers.shift();
  if (!answer) throw new Error('unexpected call to LINE');
  return answer(init?.signal as AbortSignal);
};
const status =
  (code: number, body: unknown = {}): Answer =>
  () =>
    new Response(JSON.stringify(body), {
      status: code,
      headers: { 'x-line-request-id': `request-${code}` },
    });
const never: Answer = (signal) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason as Error));
  });
const networkDown: Answer = () => Promise.reject(new TypeError(`fetch failed ${TOKEN}`));
const quotaUsedUp = status(429, { message: 'You have reached your monthly limit.' });
const tooFast = status(429, {
  message: 'The API rate limit has been exceeded. Try again later.',
});

const client = () => new LineClient(settings, fakeFetch, { timeoutMs: 50, retryDelayMs: 1 });
const push = () => client().push(LINE_USER, [message], KEY);
async function errorOf(work: Promise<unknown>): Promise<LineError> {
  const error = await work.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(LineError);
  return error as LineError;
}

beforeEach(() => {
  sent = [];
  answers = [];
  printed = [];
  for (const level of ['log', 'warn', 'error', 'debug'] as const) {
    jest.spyOn(Logger.prototype, level).mockImplementation((...args: unknown[]) => {
      printed.push(args.map(String).join(' '));
    });
  }
});
afterEach(() => {
  for (const secret of [SECRET, TOKEN, LINE_USER, PRIVATE_TEXT]) {
    expect(printed.join('\n')).not.toContain(secret);
  }
  jest.restoreAllMocks();
});

describe('push', () => {
  test('sends each reminder as a box with its own button', async () => {
    answers = [status(200)];
    await push();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      url: 'https://api.line.me/v2/bot/message/push',
      method: 'POST',
    });
    expect(sent[0]?.headers.get('authorization')).toBe(`Bearer ${TOKEN}`);
    expect(sent[0]?.headers.get('x-line-retry-key')).toBe(KEY);
    expect(JSON.parse(sent[0]?.body ?? '')).toEqual({
      to: LINE_USER,
      messages: [
        {
          type: 'template',
          altText: PRIVATE_TEXT,
          template: {
            type: 'buttons',
            text: PRIVATE_TEXT,
            actions: [{ type: 'uri', label: 'ดูรายการ', uri: message.url }],
          },
        },
      ],
    });
  });

  test('does not retry when the message is no longer wanted', async () => {
    answers = [status(500), status(200)];
    const work = client().push(LINE_USER, [message], KEY, () => Promise.resolve(false));
    expect(await errorOf(work)).toMatchObject({ problem: 'unavailable' });
    expect(sent).toHaveLength(1);
  });

  test('409 means LINE already has it', async () => {
    answers = [status(409)];
    await push();
    expect(sent).toHaveLength(1);
  });

  test.each([
    ['500', status(500)],
    ['503', status(503)],
    ['a timeout', never],
    ['a lost connection', networkDown],
    ['the rate limit', tooFast],
  ])('retries once with the same key and body after %s', async (_name, first) => {
    answers = [first, status(200)];
    await push();
    expect(sent).toHaveLength(2);
    expect(sent[1]?.headers.get('x-line-retry-key')).toBe(KEY);
    expect(sent[1]?.body).toBe(sent[0]?.body);
  });

  test.each([
    ['unavailable', 500, status(500)],
    ['timeout', undefined, never],
    ['unavailable', undefined, networkDown],
    ['rate-limit', 429, tooFast],
  ])('gives up as %s (%s) after the second try', async (problem, code, answer) => {
    answers = [answer, answer];
    const error = await errorOf(push());
    expect(error).toMatchObject({ problem, status: code });
    expect(sent).toHaveLength(2);
  });

  test.each([
    ['quota', 429, quotaUsedUp],
    ['auth', 401, status(401)],
    ['auth', 403, status(403)],
    ['rejected', 400, status(400, { message: PRIVATE_TEXT })],
  ])('does not retry %s (%s)', async (problem, code, answer) => {
    answers = [answer];
    const error = await errorOf(push());
    expect(error).toMatchObject({ problem, status: code, requestId: `request-${code}` });
    expect(sent).toHaveLength(1);
    expect(`${error.message} ${error.stack}`).not.toContain(PRIVATE_TEXT);
  });
});

describe('reply', () => {
  test('sends the text once without a retry key', async () => {
    answers = [status(200)];
    await client().reply('reply-token', 'สวัสดี');
    expect(sent[0]?.url).toBe('https://api.line.me/v2/bot/message/reply');
    // LINE ตอบ 400 ถ้า reply มี retry key
    expect(sent[0]?.headers.has('x-line-retry-key')).toBe(false);
    expect(JSON.parse(sent[0]?.body ?? '')).toEqual({
      replyToken: 'reply-token',
      messages: [{ type: 'text', text: 'สวัสดี' }],
    });
  });

  test('is not repeated because LINE may have shown it already', async () => {
    answers = [status(500)];
    await errorOf(client().reply('reply-token', 'สวัสดี'));
    expect(sent).toHaveLength(1);
  });
});

describe('isFriend', () => {
  test.each([
    [200, true],
    [404, false],
  ])('%s is %s', async (code, expected) => {
    answers = [status(code, { displayName: PRIVATE_TEXT })];
    expect(await client().isFriend(LINE_USER)).toBe(expected);
    expect(sent[0]?.url).toBe(`https://api.line.me/v2/bot/profile/${LINE_USER}`);
  });

  test('asks once more when LINE is briefly down', async () => {
    answers = [status(500), status(404)];
    expect(await client().isFriend(LINE_USER)).toBe(false);
    expect(sent).toHaveLength(2);
  });

  test('does not guess when LINE keeps failing', async () => {
    answers = [status(500), never];
    expect(await errorOf(client().isFriend(LINE_USER))).toMatchObject({ problem: 'timeout' });
    expect(sent).toHaveLength(2);
  });
});

describe('isSignedByLine', () => {
  const body = Buffer.from(JSON.stringify({ events: [{ text: 'รหัส 😀 482915' }] }));
  const sign = (content: Buffer, secret = SECRET) =>
    createHmac('sha256', secret).update(content).digest('base64');

  test('accepts the signature of exactly these bytes', () => {
    expect(client().isSignedByLine(body, sign(body))).toBe(true);
  });

  test('refuses anything else', () => {
    const changed = Buffer.from(body.toString().replace('482915', '482916'));
    expect(client().isSignedByLine(changed, sign(body))).toBe(false);
    expect(client().isSignedByLine(body, sign(body, 'other-secret'))).toBe(false);
    expect(client().isSignedByLine(body, '')).toBe(false);
    expect(client().isSignedByLine(body, undefined)).toBe(false);
    expect(client().isSignedByLine(undefined, sign(body))).toBe(false);
  });
});

describe('without settings', () => {
  const disabled = () => new LineClient(null, fakeFetch);

  test('nothing is sent and no signature is accepted', async () => {
    const body = Buffer.from('{}');
    const signedWithNothing = createHmac('sha256', '').update(body).digest('base64');
    expect(disabled().isEnabled).toBe(false);
    expect(disabled().addFriendUrl).toBeNull();
    expect(disabled().isSignedByLine(body, signedWithNothing)).toBe(false);
    expect(await errorOf(disabled().push(LINE_USER, [message], KEY))).toMatchObject({
      problem: 'disabled',
    });
    expect(await errorOf(disabled().reply('token', 'hi'))).toMatchObject({ problem: 'disabled' });
    expect(sent).toEqual([]);
  });

  test('one missing or blank variable turns LINE off and only its name is logged', () => {
    const env = {
      LINE_CHANNEL_SECRET: SECRET,
      LINE_CHANNEL_ACCESS_TOKEN: '  ',
      LINE_BASIC_ID: undefined,
    };
    expect(readLineSettings(env)).toBeNull();
    expect(printed).toEqual(['LINE disabled, missing: LINE_CHANNEL_ACCESS_TOKEN, LINE_BASIC_ID']);
  });
});

test.each(['@123abcde', '123abcde', ' @123abcde '])('makes the add-friend link of "%s"', (id) => {
  const read = readLineSettings({
    LINE_CHANNEL_SECRET: SECRET,
    LINE_CHANNEL_ACCESS_TOKEN: TOKEN,
    LINE_BASIC_ID: id,
  });
  expect(new LineClient(read, fakeFetch).addFriendUrl).toBe('https://line.me/R/ti/p/%40123abcde');
});
