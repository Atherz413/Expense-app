import childProcess, { type ChildProcess, type SpawnOptions } from 'node:child_process';
import { BadRequestException, Logger, ServiceUnavailableException } from '@nestjs/common';
import sharp from 'sharp';
import { animatedWebp, narrowPng, slipImage } from '../../test/support/slip-images';
import { HarmfulImageException, resizeInChild, stopResizing } from './resize-in-child';

const realSpawn = childProcess.spawn;
type Spawned = { args: readonly string[]; options: SpawnOptions; child: ChildProcess };

/** process ลูกที่ api เปิด / replaceWith = ใช้คำสั่งของ test แทน resize-worker แต่ options เดิมของ api */
function watchSpawn(replaceWith?: (args: readonly string[]) => [string, string[]]) {
  const spawned: Spawned[] = [];
  jest
    .spyOn(childProcess, 'spawn')
    .mockImplementation((command: string, args: readonly string[], options: SpawnOptions) => {
      const [actualCommand, actualArgs] = replaceWith?.(args) ?? [command, [...args]];
      const child = realSpawn(actualCommand, actualArgs, options);
      spawned.push({ args, options, child });
      return child;
    });
  return spawned;
}
const nodeRunning = (code: string) => (): [string, string[]] => [process.execPath, ['-e', code]];

const failureOf = (work: Promise<unknown>) =>
  work.then(
    () => null,
    (error: unknown) => error,
  );

afterEach(() => jest.restoreAllMocks());

test('resizes in a child process through pipes, without a shell', async () => {
  const spawned = watchSpawn();
  const resized = await resizeInChild(await slipImage('png'), false);
  expect(await sharp(resized).metadata()).toMatchObject({ format: 'jpeg', width: 400 });
  expect(spawned).toHaveLength(1);
  const [{ args, options }] = spawned as [Spawned];
  expect(options.shell).toBeFalsy();
  expect(options.stdio).toEqual(['pipe', 'pipe', 'ignore']);
  // มีแค่ไฟล์ของ process ลูกกับตัวเลข ไม่มี path ของไฟล์รูป
  expect(args.slice(1)).toEqual(['0', '300', '3000']);
});

test('the child process sees none of the api secrets', async () => {
  const secrets = {
    DATABASE_URL: 'postgres://secret',
    JWT_SECRET: 'jwt-secret',
    R2_SECRET_ACCESS_KEY: 'r2-secret',
    INTERNAL_API_SECRET: 'internal-secret',
  };
  Object.assign(process.env, secrets);
  watchSpawn(nodeRunning('process.stdout.write(JSON.stringify(process.env))'));
  const output = (await resizeInChild(Buffer.from('x'), false)).toString();
  for (const value of Object.values(secrets)) expect(output).not.toContain(value);
  // node ใส่ให้เองบางตัวบางเครื่อง แต่ไม่มีของ api เลย
  expect(
    Object.keys(JSON.parse(output) as object).filter((name) => !name.startsWith('__CF')),
  ).toEqual([]);
});

describe('an image that is too heavy', () => {
  test('using too much memory kills only the child and counts as harmful', async () => {
    const spawned = watchSpawn();
    const image = await narrowPng();
    // จับเวลาเฉพาะ process ลูก: ต้องจบก่อน 3 วินาที จึงแน่ใจว่าถูก kill เพราะ memory ไม่ใช่เพราะหมดเวลา
    const started = performance.now();
    expect(await failureOf(resizeInChild(image, false))).toBeInstanceOf(HarmfulImageException);
    expect(performance.now() - started).toBeLessThan(2500);
    expect(spawned[0]!.child.signalCode).toBe('SIGKILL');
    expect(process.memoryUsage.rss()).toBeLessThan(1024 ** 3);
  });

  test('taking too long is stopped after 3 seconds and counts as harmful', async () => {
    const image = await animatedWebp(100_000);
    expect(image.length).toBeLessThan(5 * 1024 * 1024);
    const started = performance.now();
    const error = await failureOf(resizeInChild(image, false));
    expect(error).toBeInstanceOf(HarmfulImageException);
    expect((error as Error).message).toBe('เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่');
    expect(performance.now() - started).toBeGreaterThanOrEqual(2900);
    expect(performance.now() - started).toBeLessThan(5000);
  }, 15_000);

  test('a child that crashes by itself counts as harmful', async () => {
    watchSpawn(nodeRunning('process.kill(process.pid, "SIGSEGV")'));
    expect(await failureOf(resizeInChild(Buffer.from('x'), false))).toBeInstanceOf(
      HarmfulImageException,
    );
  });

  test('a result bigger than any real resized image counts as harmful', async () => {
    watchSpawn(nodeRunning('process.stdout.write(Buffer.alloc(17 * 1024 * 1024))'));
    expect(await failureOf(resizeInChild(Buffer.from('x'), false))).toBeInstanceOf(
      HarmfulImageException,
    );
  });
});

describe('an image that fails slowly', () => {
  test.each([
    ['a broken image', 10],
    ['too many pixels', 11],
  ])(
    '%s after more than 1 second counts as harmful, with the same message',
    async (_name, code) => {
      watchSpawn(nodeRunning(`setTimeout(() => process.exit(${code}), 1100)`));
      const error = await failureOf(resizeInChild(Buffer.from('x'), false));
      expect(error).toBeInstanceOf(HarmfulImageException);
      expect((error as Error).message).toBe(
        code === 10 ? 'เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่' : 'รูปมีขนาดกว้างยาวเกินไป',
      );
    },
  );

  test('a broken image that fails quickly is not harmful', async () => {
    watchSpawn(nodeRunning('setTimeout(() => process.exit(10), 600)'));
    const error = await failureOf(resizeInChild(Buffer.from('x'), false));
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error).not.toBeInstanceOf(HarmfulImageException);
  });

  test.each([
    [
      'a slow success',
      'setTimeout(() => process.stdout.write("ok", () => process.exit(0)), 1100)',
      null,
    ],
    [
      'a slow server problem',
      'setTimeout(() => process.exit(1), 1100)',
      ServiceUnavailableException,
    ],
  ])('%s is not harmful', async (_name, code, expected) => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    watchSpawn(nodeRunning(code));
    const error = await failureOf(resizeInChild(Buffer.from('x'), false));
    if (expected) expect(error).toBeInstanceOf(expected);
    else expect(error).toBeNull();
  });
});

describe('not harmful', () => {
  test('a broken image is a plain 400', async () => {
    const error = await failureOf(resizeInChild((await slipImage('png')).subarray(0, 200), false));
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error).not.toBeInstanceOf(HarmfulImageException);
  });

  test('too many pixels is a plain 400 with its own message', async () => {
    const error = await failureOf(
      resizeInChild(
        await slipImage('jpeg', { width: 4001, height: 4000, progressive: true }),
        false,
      ),
    );
    expect(error).not.toBeInstanceOf(HarmfulImageException);
    expect((error as Error).message).toBe('รูปมีขนาดกว้างยาวเกินไป');
  });

  test('a JPEG the api found to need the whole image gets the lower limit', async () => {
    const baseline = await slipImage('jpeg', { width: 4001, height: 4000 });
    expect((await resizeInChild(baseline, false)).length).toBeGreaterThan(0);
    expect(await failureOf(resizeInChild(baseline, true))).toBeInstanceOf(BadRequestException);
  });

  test.each([
    ['cannot be started', (): [string, string[]] => ['/no/such/node', []]],
    ['ends for another reason', nodeRunning('process.exit(1)')],
    ['ends without a result', nodeRunning('process.exit(0)')],
  ])('a child that %s is a server problem: 503 and logged', async (_name, replaceWith) => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    watchSpawn(replaceWith);
    const error = await failureOf(resizeInChild(Buffer.from('x'), false));
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as Error).message).toBe('ย่อรูปไม่ได้ชั่วคราว กรุณาลองใหม่ภายหลัง');
    expect(logged).toHaveBeenCalledTimes(1);
  });
});

test('stopping leaves no child running', async () => {
  const spawned = watchSpawn();
  const work = failureOf(resizeInChild(await animatedWebp(100_000), false));
  while (spawned.length === 0) await new Promise((resolve) => setImmediate(resolve));
  stopResizing();
  expect(await work).toBeInstanceOf(HarmfulImageException);
  const { child } = spawned[0]!;
  expect(child.signalCode).toBe('SIGKILL');
  expect(() => process.kill(child.pid!, 0)).toThrow();
});
