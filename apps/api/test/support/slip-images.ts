import sharp from 'sharp';

type Format = 'jpeg' | 'png' | 'webp';

/** ภาพสมมติวาดด้วยโค้ด ห้ามใช้สลิปจริงใน test (spec ข้อ 9) */
export const slipImage = (
  format: Format = 'jpeg',
  { width = 400, height = 700, color = '#2563eb', progressive = false } = {},
): Promise<Buffer> =>
  sharp({ create: { width, height, channels: 3, background: color } })
    .toFormat(format, { progressive })
    .toBuffer();

/** ภาพนอน 400 × 200 ที่กล้องบอกผ่าน EXIF ว่าต้องหมุน 90° */
export const rotatedSlip = (): Promise<Buffer> =>
  sharp({ create: { width: 400, height: 200, channels: 3, background: '#2563eb' } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();

/** ต่อ byte ท้ายไฟล์ให้ได้ขนาดที่ต้องการ ตัวอ่าน JPEG หยุดที่ท้ายภาพ จึงยังเปิดได้ */
export const padTo = (image: Buffer, bytes: number): Buffer =>
  Buffer.concat([image, Buffer.alloc(bytes - image.length)]);

/** ต่อ scan เปล่าท้ายภาพ progressive ภาพยังเปิดได้ปกติ แค่ใช้เวลาแตกนานขึ้นตามจำนวน scan */
export function addScans(progressive: Buffer, count: number): Buffer {
  const endOfImage = progressive.length - 2;
  // ตาราง Huffman ที่มีรหัสเดียว: "ข้ามไปอีก 16384 block"
  const table = [0xff, 0xc4, 0, 20, 0x13, 1, ...Array<number>(15).fill(0), 0xe0];
  const scan = [0xff, 0xda, 0, 8, 1, 1, 0x03, 1, 63, 0, 0x00, 0x01];
  return Buffer.concat([
    progressive.subarray(0, endOfImage),
    Buffer.from(table),
    ...Array<Buffer>(count).fill(Buffer.from(scan)),
    progressive.subarray(endOfImage),
  ]);
}

/** ใส่ thumbnail แบบที่กล้องเก็บไว้ใน EXIF (ทั้งไฟล์ JPEG อยู่ใน segment เดียว) */
export function withThumbnail(image: Buffer, thumbnail: Buffer): Buffer {
  const tiffWithoutTags = Buffer.from('49492a00080000000000' + '00000000', 'hex');
  const exif = Buffer.concat([Buffer.from('Exif\0\0'), tiffWithoutTags, thumbnail]);
  const header = Buffer.from([0xff, 0xe1, 0, 0]);
  header.writeUInt16BE(exif.length + 2, 2);
  return Buffer.concat([image.subarray(0, 2), header, exif, image.subarray(2)]);
}
