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
