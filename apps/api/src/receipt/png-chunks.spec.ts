import { pngChunk, slipImage, withPngChunks } from '../../test/support/slip-images';
import { imageChunksOnly } from './png-chunks';

const SIGNATURE_BYTES = 8;
let png: Buffer;
beforeAll(async () => {
  png = await slipImage('png');
});

function typesOf(image: Buffer | null): string[] {
  const types: string[] = [];
  for (let at = SIGNATURE_BYTES; image && at < image.length;) {
    types.push(image.toString('latin1', at + 4, at + 8));
    at += 12 + image.readUInt32BE(at);
  }
  return types;
}

test('keeps only what is needed to draw and rotate the image, in the same order', () => {
  const data = Buffer.from('x');
  const extra = ['zTXt', 'iTXt', 'tEXt', 'iCCP', 'gAMA', 'eXIf', 'acTL', 'prVt', 'PLTE', 'tRNS'];
  const image = withPngChunks(
    png,
    extra.map((type) => pngChunk(type, data)),
  );
  const kept = typesOf(imageChunksOnly(image)).filter((type) => type !== 'IDAT');
  expect(kept).toEqual(['IHDR', 'eXIf', 'PLTE', 'tRNS', 'IEND']);
});

test('does not touch the original', () => {
  const image = withPngChunks(png, [pngChunk('tEXt', Buffer.from('note'))]);
  const before = Buffer.from(image);
  imageChunksOnly(image)!.fill(0);
  expect(image.equals(before)).toBe(true);
});

test('drops whatever follows the end of the image', () => {
  const plain = imageChunksOnly(png)!;
  expect(imageChunksOnly(Buffer.concat([png, Buffer.from('more')]))!.equals(plain)).toBe(true);
});

test('is null for a file cut anywhere', () => {
  for (let length = 0; length < png.length; length++) {
    expect(imageChunksOnly(png.subarray(0, length))).toBeNull();
  }
});

test.each([0xffffffff, 0x80000000, 0x7fffffff, 1_000_000])(
  'is null when a chunk says it is %i bytes long',
  (length) => {
    const image = withPngChunks(png, [pngChunk('tEXt', Buffer.from('note'))]);
    image.writeUInt32BE(length, 33);
    expect(imageChunksOnly(image)).toBeNull();
  },
);

test('is null when a wrong length makes it read chunks from the middle of others', () => {
  for (let length = 0; length < 45; length++) {
    const image = withPngChunks(png, [pngChunk('tEXt', Buffer.alloc(30, 0xff))]);
    image.writeUInt32BE(length, 33);
    expect(imageChunksOnly(image) === null).toBe(length !== 30);
  }
});

test('is fast with 5 MB of empty chunks', () => {
  const empty = pngChunk('eXIf', Buffer.alloc(0));
  const dropped = pngChunk('tEXt', Buffer.alloc(0));
  const pairs = Array<Buffer>(200_000).fill(Buffer.concat([empty, dropped]));
  const start = performance.now();
  expect(imageChunksOnly(withPngChunks(png, pairs))).not.toBeNull();
  expect(performance.now() - start).toBeLessThan(500);
});
