import { BadRequestException } from '@nestjs/common';
import { RECEIPT_MAX_BYTES } from '@expense/shared';
import sharp from 'sharp';
import { rotatedSlip, slipImage } from '../../test/support/slip-images';
import { checkReceiptImage } from './receipt-image';

const WRONG_TYPE = 'ใช้ได้เฉพาะไฟล์ JPG, PNG หรือ WEBP';
const UNREADABLE = 'เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่';
const TOO_MANY_PIXELS = 'รูปมีขนาดกว้างยาวเกินไป';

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
