import childProcess, { type ChildProcess, type SpawnOptions } from 'node:child_process';
import { BadRequestException } from '@nestjs/common';
import { RECEIPT_MAX_BYTES } from '@expense/shared';
import sharp from 'sharp';
import {
  addScans,
  narrowPng,
  onlyFirstScan,
  pngBomb,
  progressiveHdrSlip,
  rotatedSlip,
  slipImage,
  withPngChunks,
  withThumbnail,
} from '../../test/support/slip-images';
import { readJpegScans } from './jpeg-scans';
import { checkReceiptImage, resizeForAi } from './receipt-image';

const WRONG_TYPE = 'ใช้ได้เฉพาะไฟล์ JPG, PNG หรือ WEBP';
const UNREADABLE = 'เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่';
const TOO_MANY_PIXELS = 'รูปมีขนาดกว้างยาวเกินไป';

const countJpegScans = (image: Buffer) => readJpegScans(image).count;

const expectRejected = async (image: Buffer, message: string) => {
  const error: unknown = await checkReceiptImage(image).catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(BadRequestException);
  expect((error as Error).message).toBe(message);
};

test.each([
  ['jpeg', 'image/jpeg', 'jpg'],
  ['png', 'image/png', 'png'],
  ['webp', 'image/webp', 'webp'],
] as const)('reads the type of a %s from its bytes', async (format, contentType, extension) => {
  expect(await checkReceiptImage(await slipImage(format))).toMatchObject({
    contentType,
    extension,
  });
});

test.each([
  ['PDF', Buffer.from('%PDF-1.7\n1 0 obj')],
  ['SVG', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')],
  ['HEIC', Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic0000mif1heic')])],
  ['GIF', Buffer.from('GIF89a\x01\x00\x01\x00')],
  ['WAV, a RIFF file like WEBP', Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt ')],
  ['empty file', Buffer.alloc(0)],
])('refuses %s', (_name, image) => expectRejected(image, WRONG_TYPE));

test('refuses a file that only starts like an image', async () => {
  await expectRejected(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]), UNREADABLE);
});

test.each(['jpeg', 'png', 'webp'] as const)('refuses a %s cut in half', async (format) => {
  const noise = await sharp({
    create: {
      width: 600,
      height: 600,
      channels: 3,
      background: '#fff',
      noise: { type: 'gaussian', mean: 128, sigma: 60 },
    },
  })
    .toFormat(format)
    .toBuffer();
  await expectRejected(noise.subarray(0, noise.length / 2), UNREADABLE);
});

test('refuses more than 50 million pixels even when the file is small', async () => {
  const bomb = await slipImage('png', { width: 12_000, height: 12_000 });
  expect(bomb.length).toBeLessThan(RECEIPT_MAX_BYTES);
  await expectRejected(bomb, TOO_MANY_PIXELS);
});

test('accepts a 48 MP phone photo', async () => {
  const photo = await slipImage('jpeg', { width: 8064, height: 6048 });
  expect(await sharp((await checkReceiptImage(photo)).resized).metadata()).toMatchObject({
    width: 720,
    height: 540,
  });
});

describe.each(['jpeg', 'png'] as const)('a progressive %s', (format) => {
  test('over 16 million pixels is refused', async () => {
    const image = await slipImage(format, { width: 4001, height: 4000, progressive: true });
    await expectRejected(image, TOO_MANY_PIXELS);
  });

  test('of 16 million pixels is accepted', async () => {
    const image = await slipImage(format, { width: 4000, height: 4000, progressive: true });
    expect((await checkReceiptImage(image)).resized.length).toBeGreaterThan(0);
  });
});

describe('a progressive JPEG with an HDR gain map', () => {
  test('is really one that sharp does not call progressive', async () => {
    const { isProgressive, gainMap } = await sharp(await progressiveHdrSlip(400, 700)).metadata();
    expect(isProgressive).toBe(false);
    expect(gainMap).toBeDefined();
  });

  test('has the same limit when it has a single scan', async () => {
    const image = await progressiveHdrSlip(4008, 4000, onlyFirstScan);
    expect((await sharp(image).metadata()).isProgressive).toBe(false);
    expect(countJpegScans(image)).toBe(1);
    await expectRejected(image, TOO_MANY_PIXELS);
    const small = await progressiveHdrSlip(400, 700, onlyFirstScan);
    expect((await checkReceiptImage(small)).resized.length).toBeGreaterThan(0);
  });

  test('has the same 16 million pixel limit', async () => {
    await expectRejected(await progressiveHdrSlip(4008, 4000), TOO_MANY_PIXELS);
    const image = await progressiveHdrSlip(4000, 4000);
    expect((await checkReceiptImage(image)).resized.length).toBeGreaterThan(0);
  });
});

describe('a JPEG with many scans', () => {
  let photo: Buffer;
  let ownScans: number;
  beforeAll(async () => {
    photo = await slipImage('jpeg', { progressive: true });
    ownScans = countJpegScans(photo);
  });
  const withScans = (total: number) => addScans(photo, total - ownScans);

  test('a normal progressive photo has about ten and is accepted', async () => {
    expect(ownScans).toBe(10);
    expect((await checkReceiptImage(photo)).resized.length).toBeGreaterThan(0);
    expect(countJpegScans(await slipImage('jpeg'))).toBe(1);
  });

  test('50 scans are accepted, 51 are refused before sharp sees the image', async () => {
    expect((await checkReceiptImage(withScans(50))).resized.length).toBeGreaterThan(0);
    const spawn = jest.spyOn(childProcess, 'spawn');
    await expectRejected(withScans(51), UNREADABLE);
    expect(spawn).not.toHaveBeenCalled();
    spawn.mockRestore();
  });

  test('only a JPEG read strip by strip gets the higher pixel limit', async () => {
    const baseline = await slipImage('jpeg');
    expect(readJpegScans(baseline).needsWholeImage).toBe(false);
    expect(readJpegScans(photo).needsWholeImage).toBe(true);
    expect(readJpegScans(onlyFirstScan(photo)).needsWholeImage).toBe(true);
    // baseline ที่ scan แรกมีข้อมูลสีแค่ช่องเดียวจาก 3 ช่อง
    const split = Buffer.from(baseline);
    split[split.indexOf(Buffer.from([0xff, 0xda])) + 4] = 1;
    expect(readJpegScans(split)).toEqual({ count: 1, needsWholeImage: true });
  });

  test('the scans of an EXIF thumbnail are not counted', async () => {
    const image = withThumbnail(photo, withScans(60));
    expect(countJpegScans(image)).toBe(ownScans);
    expect((await checkReceiptImage(image)).resized.length).toBeGreaterThan(0);
  });

  test('a second image after the end of the first is not counted', () => {
    expect(countJpegScans(Buffer.concat([photo, withScans(60)]))).toBe(ownScans);
  });

  // ตัวอ่าน JPEG ข้าม marker เหล่านี้โดยไม่ดูความยาว ถ้าเราข้ามตามความยาวจะซ่อน scan ไว้ข้างหลังได้
  test.each([
    ['restart marker', [0xff, 0xd0]],
    ['reserved marker with a length', [0xff, 0x02, 0xff, 0xff]],
    ['stuffed byte', [0xff, 0x00, 0xff, 0xff]],
    ['run of fill bytes', [0xff, 0xff, 0xff]],
    ['segment shorter than its own length field', [0xff, 0xfe, 0, 0]],
  ])('a %s does not hide the scans after it', (_name, bytes) => {
    const many = withScans(60);
    const firstScan = many.indexOf(Buffer.from([0xff, 0xda]));
    const hidden = Buffer.concat([
      many.subarray(0, firstScan),
      Buffer.from(bytes),
      many.subarray(firstScan),
    ]);
    expect(countJpegScans(hidden)).toBe(60);
  });

  test('a file cut anywhere is counted without an error', () => {
    for (let length = 0; length < photo.length; length += 7) {
      expect(countJpegScans(photo.subarray(0, length))).toBeLessThanOrEqual(ownScans);
    }
  });
});

describe('a PNG with extra chunks', () => {
  /** memory ของ api ที่เพิ่มสูงสุดระหว่างทำงาน (MB) */
  async function memoryAdded(work: () => Promise<unknown>): Promise<number> {
    const before = process.memoryUsage.rss();
    let most = before;
    const sample = () => (most = Math.max(most, process.memoryUsage.rss()));
    const timer = setInterval(sample, 2);
    await work().finally(() => clearInterval(timer));
    sample();
    return (most - before) / 1024 ** 2;
  }

  test.each(['zTXt', 'iTXt', 'iCCP'] as const)(
    'is resized without unpacking %s chunks',
    async (type) => {
      const image = withPngChunks(await slipImage('png'), pngBomb(type, 40));
      expect(image.length).toBeLessThan(400_000);
      const added = await memoryAdded(async () => {
        const { resized } = await checkReceiptImage(image);
        expect(await sharp(resized).metadata()).toMatchObject({ width: 400, height: 700 });
      });
      expect(added).toBeLessThan(100);
    },
  );

  test('sharp never sees those chunks, not even to read the size', async () => {
    const image = withPngChunks(await slipImage('png'), pngBomb('iCCP', 1));
    const sent: Buffer[] = [];
    const realSpawn = childProcess.spawn;
    const spawn = jest.spyOn(childProcess, 'spawn').mockImplementation(((
      command: string,
      args: string[],
      options: SpawnOptions,
    ) => {
      const child = realSpawn(command, args, options);
      const end = child.stdin!.end.bind(child.stdin!) as (data: Buffer) => void;
      Object.assign(child.stdin!, {
        end: (data: Buffer) => {
          sent.push(data);
          end(data);
        },
      });
      return child;
    }) as typeof childProcess.spawn);
    await checkReceiptImage(image);
    spawn.mockRestore();
    expect(sent).toHaveLength(1);
    expect(sent[0]!.includes('iCCP')).toBe(false);
    expect(image.includes('iCCP')).toBe(true);
  });

  test('is refused when a chunk length is wrong', async () => {
    const image = withPngChunks(await slipImage('png'), pngBomb('zTXt', 1));
    image.writeUInt32BE(0xffffffff, 33);
    await expectRejected(image, UNREADABLE);
  });

  test('keeps the colours of a palette image and shows white where it is transparent', async () => {
    const half = await sharp({
      create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .composite([
        {
          input: {
            create: {
              width: 20,
              height: 10,
              channels: 4,
              background: { r: 220, g: 38, b: 38, alpha: 1 },
            },
          },
          top: 0,
          left: 0,
        },
      ])
      .png({ palette: true })
      .toBuffer();
    expect(half.includes('PLTE') && half.includes('tRNS')).toBe(true);
    const { resized } = await checkReceiptImage(half);
    const pixels = await sharp(resized).raw().toBuffer();
    const at = (row: number) => [...pixels.subarray((row * 20 + 10) * 3, (row * 20 + 10) * 3 + 3)];
    const [red, green, blue] = at(2);
    expect(red).toBeGreaterThan(200);
    expect(Math.max(green!, blue!)).toBeLessThan(60);
    expect(Math.min(...at(17))).toBeGreaterThan(250);
  });

  test('is turned upright by its eXIf chunk', async () => {
    const sideways = await sharp({
      create: { width: 400, height: 200, channels: 3, background: '#2563eb' },
    })
      .withMetadata({ orientation: 6 })
      .png()
      .toBuffer();
    expect(sideways.includes('eXIf')).toBe(true);
    const { resized } = await checkReceiptImage(sideways);
    expect(await sharp(resized).metadata()).toMatchObject({ width: 200, height: 400 });
  });
});

describe('the queue', () => {
  const realSpawn = childProcess.spawn;
  afterEach(() => jest.restoreAllMocks());

  /** ตอนเปิดแต่ละ process ลูก process ก่อนหน้าต้องจบแล้วจริง ไม่ใช่แค่ถูกสั่ง kill */
  function expectOneChildAtATime(replaceFirst?: string) {
    const children: ChildProcess[] = [];
    jest.spyOn(childProcess, 'spawn').mockImplementation(((
      command: string,
      args: string[],
      options: SpawnOptions,
    ) => {
      for (const earlier of children) {
        expect(earlier.exitCode !== null || earlier.signalCode !== null).toBe(true);
      }
      const replaced = children.length === 0 && replaceFirst;
      const child = replaced
        ? realSpawn(process.execPath, ['-e', replaceFirst], options)
        : realSpawn(command, args, options);
      children.push(child);
      return child;
    }) as typeof childProcess.spawn);
    return children;
  }

  test('resizes three images sent together one at a time', async () => {
    const children = expectOneChildAtATime();
    const image = await slipImage('webp');
    const results = await Promise.all([1, 2, 3].map(() => checkReceiptImage(image)));
    expect(results.map(({ resized }) => resized.length > 0)).toEqual([true, true, true]);
    expect(children).toHaveLength(3);
  });

  test('goes on after a broken image', async () => {
    const good = await slipImage();
    const cut = (await slipImage('png')).subarray(0, 200);
    await Promise.all([expectRejected(cut, UNREADABLE), checkReceiptImage(good)]);
    await checkReceiptImage(good);
  });

  test('goes on only after a child that ran out of memory has really ended', async () => {
    const children = expectOneChildAtATime();
    const [heavy, good] = await Promise.all([narrowPng(), slipImage()]);
    const results = await Promise.allSettled([checkReceiptImage(heavy), checkReceiptImage(good)]);
    expect(results.map(({ status }) => status)).toEqual(['rejected', 'fulfilled']);
    expect(children).toHaveLength(2);
  });
});

describe('the resized copy', () => {
  const metadataOf = async (image: Buffer) =>
    sharp((await checkReceiptImage(image)).resized).metadata();

  test('is a JPEG 720 px wide', async () => {
    const image = await slipImage('png', { width: 1440, height: 3000 });
    expect(await metadataOf(image)).toMatchObject({ format: 'jpeg', width: 720, height: 1500 });
  });

  test('is never enlarged', async () => {
    expect(await metadataOf(await slipImage())).toMatchObject({ width: 400, height: 700 });
  });

  test('stands upright when the camera stored it sideways', async () => {
    expect(await metadataOf(await rotatedSlip())).toMatchObject({ width: 200, height: 400 });
  });

  test('has a white background where the PNG was transparent', async () => {
    const transparent = await sharp({
      create: { width: 10, height: 10, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    })
      .png()
      .toBuffer();
    const { resized } = await checkReceiptImage(transparent);
    const [red] = await sharp(resized).raw().toBuffer();
    expect(red).toBeGreaterThan(250);
  });
});

describe('shrinking a stored image again', () => {
  afterEach(() => jest.restoreAllMocks());
  const never = new AbortController().signal;

  test.each(['jpeg', 'png', 'webp'] as const)(
    'a %s gives the same bytes as the upload',
    async (format) => {
      const image = await slipImage(format);
      const { resized } = await checkReceiptImage(image);
      expect((await resizeForAi(image, never)).equals(resized)).toBe(true);
    },
  );

  test('a file that is no image is refused', async () => {
    await expect(resizeForAi(Buffer.from('gone'), never)).rejects.toThrow(BadRequestException);
  });

  test('one that is no longer wanted stops waiting, starts no process and holds up nobody', async () => {
    const image = await slipImage('jpeg');
    const spawn = jest.spyOn(childProcess, 'spawn');
    const controller = new AbortController();
    const first = checkReceiptImage(image);
    const unwanted = resizeForAi(image, controller.signal);
    const last = checkReceiptImage(image);
    controller.abort(new Error('too late'));
    let firstIsDone = false;
    void first.then(() => (firstIsDone = true));
    await expect(unwanted).rejects.toThrow('too late');
    expect(firstIsDone).toBe(false);
    await Promise.all([first, last]);
    expect(spawn).toHaveBeenCalledTimes(2);
  });
});
