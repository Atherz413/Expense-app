import { BadRequestException } from '@nestjs/common';
import type { ReceiptImageType } from '@expense/shared';
import sharp from 'sharp';

/** รูป 48 MP ของมือถือ (48.8 ล้าน) ยังผ่าน / กันไฟล์เล็กที่แตกแล้วกิน memory มหาศาล (spec ข้อ 10 F1) */
const MAX_PIXELS = 50_000_000;
/** progressive / interlaced ต้องแตกทั้งรูปไว้ใน memory แบบอื่นอ่านทีละแถบ */
const MAX_PIXELS_PROGRESSIVE = 16_000_000;
const RESIZE_TIMEOUT_SECONDS = 10;
/** ขนาดและคุณภาพที่ส่งให้ AI (spec ข้อ 10 F1) */
const RESIZED_WIDTH = 720;
const RESIZED_QUALITY = 90;

// ค่าเริ่มต้นเก็บรูปที่แตกแล้วค้างไว้ใน memory แต่เราไม่เคยย่อรูปเดิมซ้ำ
sharp.cache(false);

type ImageType = { contentType: ReceiptImageType; extension: 'jpg' | 'png' | 'webp' };

export type CheckedImage = ImageType & {
  /** JPEG กว้างไม่เกิน 720 px หมุนตั้งตรงแล้ว ใช้ส่ง AI ใน Phase 6 ไม่เก็บที่ไหน */
  resized: Buffer;
};

/** ชนิดไฟล์มาจาก byte ต้นไฟล์เท่านั้น ชื่อไฟล์และ Content-Type ที่ส่งมาปลอมได้ */
function detectType(image: Buffer): ImageType | null {
  const startsWith = (bytes: string, at = 0) =>
    image.subarray(at, at + bytes.length).equals(Buffer.from(bytes, 'latin1'));
  if (startsWith('\xff\xd8\xff')) return { contentType: 'image/jpeg', extension: 'jpg' };
  if (startsWith('\x89PNG\r\n\x1a\n')) return { contentType: 'image/png', extension: 'png' };
  if (startsWith('RIFF') && startsWith('WEBP', 8)) {
    return { contentType: 'image/webp', extension: 'webp' };
  }
  return null;
}

/** ไม่ผ่าน → 400 / การย่อแตกรูปทั้งใบ จึงพิสูจน์ด้วยว่ารูปเปิดได้จริง */
export async function checkReceiptImage(image: Buffer): Promise<CheckedImage> {
  const type = detectType(image);
  if (!type) throw new BadRequestException('ใช้ได้เฉพาะไฟล์ JPG, PNG หรือ WEBP');

  return { ...type, resized: await oneAtATime(() => resizeWithinLimits(image)) };
}

async function resizeWithinLimits(image: Buffer): Promise<Buffer> {
  // ยังไม่แตกรูป จึงปิดเพดานของ sharp แล้วเทียบเองเพื่อบอกเหตุผลได้ตรง
  // แต่ WEBP จอง memory เท่ารูปที่แตกแล้วตั้งแต่ตรงนี้ จึงต้องอยู่ในคิวด้วย
  const { width, height, isProgressive } = await readable(
    sharp(image, { limitInputPixels: false }).metadata(),
  );
  if (width * height > (isProgressive ? MAX_PIXELS_PROGRESSIVE : MAX_PIXELS)) {
    throw new BadRequestException('รูปมีขนาดกว้างยาวเกินไป');
  }
  return readable(resize(image));
}

const resize = (image: Buffer): Promise<Buffer> =>
  // failOn: รูปจากกล้องบางรุ่นมีคำเตือนเล็กน้อยแต่เปิดได้ปกติ ปฏิเสธเฉพาะที่เสียจริงหรือขาด
  sharp(image, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
    .timeout({ seconds: RESIZE_TIMEOUT_SECONDS })
    .autoOrient()
    .resize({ width: RESIZED_WIDTH, withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: RESIZED_QUALITY })
    .toBuffer();

let lastInQueue: Promise<unknown> = Promise.resolve();

/** ย่อทีละรูปทั้ง api กัน memory พุ่งเมื่อส่งพร้อมกัน / งานที่ล้มเหลวไม่ขวางงานถัดไป (spec ข้อ 9) */
function oneAtATime<Result>(work: () => Promise<Result>): Promise<Result> {
  const result = lastInQueue.then(work);
  const done = () => undefined;
  lastInQueue = result.then(done, done);
  return result;
}

const readable = <Result>(work: Promise<Result>): Promise<Result> =>
  work.catch(() => {
    throw new BadRequestException('เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่');
  });
