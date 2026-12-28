import { Logger } from '@nestjs/common';
import { SlipAi, SlipAiError, type RawSlip } from './slip-ai';

/** SDK จริงกับ fetch ปลอม ดูว่าส่งอะไรออกไปบ้าง ไม่ยิง Claude จริง */
const KEY = 'test-anthropic-key';
const SECRET_TEXT = 'ร้านลับของฉัน';
const slip: RawSlip = {
  isSlip: true,
  amount: '1,250.00',
  day: 24,
  month: 12,
  year: 2569,
  merchant: SECRET_TEXT,
  categoryNumber: 2,
};

type Sent = { url: string; headers: Headers; body: Record<string, unknown> };
let sent: Sent[];
let respond: (signal: AbortSignal | null | undefined) => Response | Promise<Response>;
let printed: string[];

const fakeFetch: typeof fetch = (url, init) => {
  sent.push({
    url: url instanceof Request ? url.url : url.toString(),
    headers: new Headers(init?.headers),
    body: JSON.parse(init?.body as string) as Record<string, unknown>,
  });
  return Promise.resolve(respond(init?.signal));
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const reply = (text: string, stopReason = 'end_turn', before: unknown[] = []) =>
  json(200, {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [...before, { type: 'text', text }],
    stop_reason: stopReason,
    usage: { input_tokens: 2700, output_tokens: 300 },
  });
const failure = (status: number, type: string) =>
  json(status, { type: 'error', error: { type, message: `about ${SECRET_TEXT}` } });

const read = (ai = new SlipAi(KEY, fakeFetch), signal = new AbortController().signal) =>
  ai.read(Buffer.from('image'), ['มื้อหลัก', 'เดินทาง'], signal);
const problemOf = async (reading: Promise<unknown>) => {
  const error = await reading.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(SlipAiError);
  return error as SlipAiError;
};

beforeEach(() => {
  sent = [];
  printed = [];
  respond = () => reply(JSON.stringify(slip));
  const keep = (...args: unknown[]) => {
    printed.push(
      args.map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(arg))).join(' '),
    );
  };
  for (const level of ['log', 'info', 'debug', 'warn', 'error'] as const) {
    jest.spyOn(console, level).mockImplementation(keep);
  }
  for (const level of ['log', 'warn', 'error'] as const) {
    jest.spyOn(Logger.prototype, level).mockImplementation(keep);
  }
});
afterEach(() => {
  jest.restoreAllMocks();
  for (const name of ['ANTHROPIC_LOG', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_BASE_URL']) {
    delete process.env[name];
  }
});

describe('the request', () => {
  test('is one message with the image first and no tools', async () => {
    await expect(read()).resolves.toEqual({ slip, tokens: { input: 2700, output: 300 } });
    expect(sent).toHaveLength(1);
    const { body } = sent[0]!;
    expect(body).toMatchObject({
      model: 'claude-haiku-5-5',
      max_tokens: 4096,
      output_config: { effort: 'medium', format: { type: 'json_schema' } },
    });
    for (const name of ['tools', 'temperature', 'thinking', 'top_p', 'top_k']) {
      expect(body).not.toHaveProperty(name);
    }
    const [message] = body.messages as [{ content: { type: string; text?: string }[] }];
    expect(message.content.map(({ type }) => type)).toEqual(['image', 'text']);
    expect(message.content[0]).toEqual({
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/jpeg',
        data: Buffer.from('image').toString('base64'),
      },
    });
    expect(message.content[1]?.text).toContain('1. "มื้อหลัก"\n2. "เดินทาง"');
  });

  test('asks for no category instead of a catch-all, but still lists every category', async () => {
    const ai = new SlipAi(KEY, fakeFetch);
    await ai.read(Buffer.from('image'), ['มื้อหลัก', 'อื่นๆ'], new AbortController().signal);
    const { system, messages } = sent[0]!.body as {
      system: string;
      messages: [{ content: { text?: string }[] }];
    };
    const rule = system.split('\n').find((line) => line.startsWith('- categoryNumber:'));
    expect(rule).toMatch(/never .*"อื่นๆ".*"Other".*"Misc".*null/i);
    expect(rule).toMatch(/many kinds of goods.*null/i);
    // ผู้ใช้เปลี่ยนชื่อหมวดได้ จึงไม่ตัดออกด้วยการเทียบชื่อ (spec ข้อ 9)
    expect(messages[0].content[1]?.text).toContain('2. "อื่นๆ"');
  });

  test('a category name cannot add lines of its own', async () => {
    const ai = new SlipAi(KEY, fakeFetch);
    await ai.read(Buffer.from('image'), ['a"\n9. "b'], new AbortController().signal);
    const [message] = sent[0]!.body.messages as [{ content: { text?: string }[] }];
    expect(message.content[1]?.text).toContain('1. "a\\"\\n9. \\"b"');
  });

  test('goes to Anthropic with our key whatever the environment says', async () => {
    process.env.ANTHROPIC_BASE_URL = 'https://elsewhere.test';
    process.env.ANTHROPIC_AUTH_TOKEN = 'other-token';
    await read();
    expect(new URL(sent[0]!.url).origin).toBe('https://api.anthropic.com');
    const headers = JSON.stringify([...sent[0]!.headers]);
    expect(headers).toContain(KEY);
    expect(headers).not.toContain('other-token');
  });
});

describe('the answer', () => {
  test('is found after a thinking block', async () => {
    const thinking = { type: 'thinking', thinking: '', signature: 'x' };
    respond = () => reply(JSON.stringify(slip), 'end_turn', [thinking]);
    await expect(read()).resolves.toMatchObject({ slip });
  });

  test.each([
    ['refusal', 'refused'],
    ['max_tokens', 'bad-answer'],
  ])('stopped by %s is not used even when it is valid JSON', async (stopReason, problem) => {
    respond = () => reply(JSON.stringify(slip), stopReason);
    expect(await problemOf(read())).toMatchObject({
      problem,
      tokens: { input: 2700, output: 300 },
    });
  });

  test.each([
    ['cut JSON', '{"isSlip": true'],
    ['a missing field', JSON.stringify({ ...slip, amount: undefined })],
    ['a wrong type', JSON.stringify({ ...slip, day: '24' })],
  ])('with %s is refused', async (_name, text) => {
    respond = () => reply(text);
    expect((await problemOf(read())).problem).toBe('bad-answer');
  });
});

describe('failures', () => {
  test.each([
    [400, 'invalid_request_error', 'unavailable'],
    [401, 'authentication_error', 'auth'],
    [402, 'billing_error', 'billing'],
    [403, 'permission_error', 'auth'],
    [429, 'rate_limit_error', 'rate-limit'],
    [500, 'api_error', 'unavailable'],
    [529, 'overloaded_error', 'unavailable'],
  ])('%i is asked once and reported as a problem', async (status, type, problem) => {
    respond = () => failure(status, type);
    expect(await problemOf(read())).toMatchObject({ problem, status });
    expect(sent).toHaveLength(1);
  });

  test('no connection is asked once', async () => {
    respond = () => Promise.reject(new TypeError('fetch failed'));
    expect((await problemOf(read())).problem).toBe('unavailable');
    expect(sent).toHaveLength(1);
  });

  test('stops waiting when the signal aborts', async () => {
    respond = (signal) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    expect((await problemOf(read(undefined, AbortSignal.timeout(50)))).problem).toBe('timeout');
    expect(sent).toHaveLength(1);
  });

  test.each([undefined, '', '  '])('without a key (%j) nothing is sent', async (key) => {
    process.env.ANTHROPIC_AUTH_TOKEN = 'other-token';
    expect((await problemOf(read(new SlipAi(key, fakeFetch)))).problem).toBe('no-key');
    expect(sent).toHaveLength(0);
    expect(printed.join()).toContain('ANTHROPIC_API_KEY');
  });
});

test('nothing private is printed or kept in the error, even with SDK debugging on', async () => {
  process.env.ANTHROPIC_LOG = 'debug';
  const ai = new SlipAi(KEY, fakeFetch);
  await read(ai);
  respond = () => failure(400, 'invalid_request_error');
  const errors = [await problemOf(read(ai))];
  respond = () => reply(`{"merchant": "${SECRET_TEXT}`);
  errors.push(await problemOf(read(ai)));
  expect(printed).toEqual([]);
  for (const error of errors) {
    expect(error.cause).toBeUndefined();
    expect(`${error.message} ${error.stack} ${JSON.stringify(error)}`).not.toContain(SECRET_TEXT);
  }
});
