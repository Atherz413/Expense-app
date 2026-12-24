/**
 * process แยกสำหรับย่อรูปสลิป 1 รูปแล้วจบ (spec ข้อ 9)
 * รูปที่ทำขึ้นให้กิน memory หรือเวลามหาศาลจะทำให้ process นี้ถูก kill แทน api
 * รับรูปทาง stdin ส่ง JPEG ทาง stdout / ไม่ได้รับ env ของ api และไม่ import ไฟล์อื่นในโปรเจกต์
 * argv: needsWholeImage (1/0), เพดาน memory (MB), เวลาสูงสุด (ms)
 */
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

/** ต้องตรงกับ receipt-image.ts */
const EXIT_UNREADABLE = 10;
const EXIT_TOO_MANY_PIXELS = 11;

/** รูป 48 MP ของมือถือ (48.8 ล้าน) ยังผ่าน / กันไฟล์เล็กที่แตกแล้วกิน memory มหาศาล (spec ข้อ 10 F1) */
const MAX_PIXELS = 50_000_000;
/** progressive / interlaced ต้องแตกทั้งรูปไว้ใน memory แบบอื่นอ่านทีละแถบ */
const MAX_PIXELS_PROGRESSIVE = 16_000_000;
/** ขนาดและคุณภาพที่ส่งให้ AI (spec ข้อ 10 F1) */
const RESIZED_WIDTH = 720;
const RESIZED_QUALITY = 90;

const [needsWholeImage, maxMemoryMb, maxMilliseconds] = process.argv.slice(2);
const maxMemory = Number(maxMemoryMb) * 1024 * 1024;

// Linux: ถ้า memory ทั้งเครื่องหมด ให้ระบบเลือก kill process นี้ก่อน api / เครื่องอื่นไม่มีไฟล์นี้
try {
  writeFileSync('/proc/self/oom_score_adj', '1000');
} catch {
  // ไม่มีผลกับการย่อ
}

// sharp ทำงานนอก event loop ตัวจับเวลานี้จึงเดินได้ตลอดระหว่างแตกรูป
setInterval(() => {
  if (process.memoryUsage.rss() > maxMemory) process.kill(process.pid, 'SIGKILL');
}, 5);
// api สั่ง kill เมื่อครบเวลาอยู่แล้ว ตัวนี้กันกรณี api ตายไปก่อน
setTimeout(() => process.kill(process.pid, 'SIGKILL'), Number(maxMilliseconds) + 1000).unref();

// ค่าเริ่มต้นเก็บรูปที่แตกแล้วค้างไว้ใน memory แต่เราไม่เคยย่อรูปเดิมซ้ำ
sharp.cache(false);

async function resize(image: Buffer): Promise<Buffer | number> {
  try {
    // ยังไม่แตกรูป จึงปิดเพดานของ sharp แล้วเทียบเองเพื่อบอกเหตุผลได้ตรง
    const { width, height, isProgressive } = await sharp(image, {
      limitInputPixels: false,
    }).metadata();
    // sharp ไม่บอกว่า JPEG ที่มี gain map (HDR) เป็น progressive จึงดูค่าที่ api อ่านจากไฟล์ด้วย
    const inMemoryAtOnce = isProgressive || needsWholeImage === '1';
    if (width * height > (inMemoryAtOnce ? MAX_PIXELS_PROGRESSIVE : MAX_PIXELS)) {
      return EXIT_TOO_MANY_PIXELS;
    }
    // failOn: รูปจากกล้องบางรุ่นมีคำเตือนเล็กน้อยแต่เปิดได้ปกติ ปฏิเสธเฉพาะที่เสียจริงหรือขาด
    return await sharp(image, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
      .autoOrient()
      .resize({ width: RESIZED_WIDTH, withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: RESIZED_QUALITY })
      .toBuffer();
  } catch {
    return EXIT_UNREADABLE;
  }
}

const chunks: Buffer[] = [];
process.stdin.on('data', (chunk: Buffer) => chunks.push(chunk));
process.stdin.on('end', () => {
  void resize(Buffer.concat(chunks)).then((result) => {
    if (typeof result === 'number') process.exit(result);
    process.stdout.write(result, () => process.exit(0));
  });
});
