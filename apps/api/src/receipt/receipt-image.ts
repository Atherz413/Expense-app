import { BadRequestException } from '@nestjs/common';
import type { ReceiptImageType } from '@expense/shared';
import { readJpegScans } from './jpeg-scans';
import { imageChunksOnly } from './png-chunks';
import { resizeInChild } from './resize-in-child';

/**
 * รูปปกติมีไม่เกิน ~20 / เวลาแตกรูปโตตามจำนวน scan ทำให้รูปปกติไม่ชนเพดาน 3 วินาทีของ process ลูก
 * แย่สุดที่ 16 ล้าน pixel: 50 scan = 1.6 วินาที, 75 = 2.3 วินาที (วัด 23 Dec 2026)
 */
const MAX_JPEG_SCANS = 50;
type ImageType = { contentType: ReceiptImageType; extension: 'jpg' | 'png' | 'webp' };

export type CheckedImage = ImageType & {
  /** JPEG กว้างไม่เกิน 720 px หมุนตั้งตรงแล้ว ใช้ส่ง AI ไม่เก็บที่ไหน */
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
  return { ...type, resized: await resize(image, type) };
}

/**
 * ย่อรูปที่เก็บไว้แล้วอีกครั้งเพื่อส่ง AI ใช้กฎและคิวเดียวกับตอนอัปโหลด
 * signal หยุด → เลิกรอทันที และถ้ายังไม่ถึงคิวจะไม่เปิด process ลูก
 */
export async function resizeForAi(image: Buffer, signal: AbortSignal): Promise<Buffer> {
  const type = detectType(image);
  if (!type) throw unreadable();
  const stopped = new Promise<never>((_resolve, reject) => {
    const stop = () => reject(signal.reason as Error);
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
  return Promise.race([resize(image, type, signal), stopped]);
}

async function resize(image: Buffer, type: ImageType, signal?: AbortSignal): Promise<Buffer> {
  const scans = type.extension === 'jpg' ? readJpegScans(image) : null;
  if (scans && scans.count > MAX_JPEG_SCANS) throw unreadable();
  return oneAtATime(() => {
    signal?.throwIfAborted();
    // ทำสำเนาในคิว รูปที่รอจะได้ไม่ถือ memory สองเท่า / ห้ามส่ง PNG ต้นฉบับให้ sharp แม้แค่อ่านขนาด (spec ข้อ 9)
    // ทีละรูป: memory ของ process ลูกรวมกันไม่เกินเพดานของ 1 ตัว (spec ข้อ 9)
    const safeCopy = type.extension === 'png' ? imageChunksOnly(image) : image;
    if (!safeCopy) throw unreadable();
    return resizeInChild(safeCopy, scans?.needsWholeImage ?? false);
  });
}

let lastInQueue: Promise<unknown> = Promise.resolve();

/**
 * ย่อทีละรูปทั้ง api กัน memory พุ่งเมื่อส่งพร้อมกัน / งานที่ล้มเหลวไม่ขวางงานถัดไป (spec ข้อ 9)
 * ความยาวคิวไม่เกินช่องอัปโหลดรวม 10 ช่อง (receipt-file.interceptor.ts) + ช่องอ่านสลิป 4 ช่อง (slip-reader.ts)
 */
function oneAtATime<Result>(work: () => Promise<Result>): Promise<Result> {
  const result = lastInQueue.then(work);
  const done = () => undefined;
  lastInQueue = result.then(done, done);
  return result;
}

const unreadable = () => new BadRequestException('เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่');
