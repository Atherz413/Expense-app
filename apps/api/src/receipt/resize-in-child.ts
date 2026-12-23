import childProcess, { type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { BadRequestException, Logger, ServiceUnavailableException } from '@nestjs/common';

/** ต้องตรงกับ resize-worker.mts */
const EXIT_OK = 0;
const EXIT_UNREADABLE = 10;
const EXIT_TOO_MANY_PIXELS = 11;

/**
 * RSS ทั้ง process รวม node + sharp ~70 MB / รูปหนักสุดที่อนุญาตบน Linux ใช้ไม่เกิน 246 MB
 * ยกเว้น PNG 16383 × 3050 16-bit ที่หมุน (314 MB) ซึ่ง spec ยอมให้ถูกปฏิเสธ (วัด 23 Dec 2026)
 * ต้องวัดซ้ำบนเครื่องที่ deploy (แผน Phase 5 "ต้องวัดซ้ำตอน deploy")
 */
const MAX_MEMORY_MB = 300;
/** นับตั้งแต่เปิด process รวมเวลาเริ่ม node */
const MAX_MILLISECONDS = 3000;
/** รูปเสียธรรมดาจบในไม่ถึง 0.1 วินาที ที่ล้มเหลวช้ากว่านี้คือรูปที่ทำขึ้นให้ยึดคิว (spec ข้อ 9) */
const SLOW_FAILURE_MILLISECONDS = 1000;
/** JPEG กว้าง 720 px ของรูปสูงสุดที่อนุญาต ไม่ถึงขนาดนี้ */
const MAX_RESULT_BYTES = 16 * 1024 * 1024;

// ตอน test รันจากไฟล์ .mts ด้วย type stripping ของ Node / หลัง build เป็น .mjs
const WORKER = join(
  __dirname,
  __filename.endsWith('.ts') ? 'resize-worker.mts' : 'resize-worker.mjs',
);
const UNREADABLE = 'เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่';
const logger = new Logger('ReceiptResize');
const running = new Set<ChildProcess>();

/** process ลูกถูก kill หรือพังเพราะรูป: ผู้ใช้ต้องรอ 1 นาที (spec ข้อ 9) */
export class HarmfulImageException extends BadRequestException {
  constructor(message = UNREADABLE) {
    super(message);
  }
}

/** ย่อใน process แยก รูปที่กิน memory หรือเวลามหาศาลทำให้ process นั้นถูก kill แทน api */
export function resizeInChild(image: Buffer, needsWholeImage: boolean): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const args = [WORKER, needsWholeImage ? '1' : '0', `${MAX_MEMORY_MB}`, `${MAX_MILLISECONDS}`];
    // ไม่ส่ง env ของ api (DATABASE_URL, JWT, R2_*) และไม่ผ่าน shell / รูปเข้าและออกทาง pipe ไม่เขียนไฟล์
    const child = childProcess.spawn(process.execPath, args, {
      env: {},
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    running.add(child);
    const startedAt = performance.now();
    let killedByUs = false;
    let failedToStart: Error | null = null;
    const kill = () => {
      killedByUs = true;
      child.kill('SIGKILL');
    };
    const timer = setTimeout(kill, MAX_MILLISECONDS);

    const chunks: Buffer[] = [];
    let received = 0;
    child.stdout?.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received > MAX_RESULT_BYTES) return kill();
      chunks.push(chunk);
    });
    // process ลูกจบก่อนอ่าน stdin ครบ (เช่นถูก kill) ไม่ใช่ error ของ api
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(image);
    child.on('error', (error) => (failedToStart = error));

    // close = process จบแล้วและ pipe ปิดครบ คิวจึงเดินต่อหลังจุดนี้เท่านั้น ไม่ใช่ตอนสั่ง kill
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      running.delete(child);
      if (failedToStart) {
        logger.error(`Resize process failed to start: ${failedToStart.message}`);
        return reject(unavailable());
      }
      if (killedByUs || signal) return reject(new HarmfulImageException());
      if (code === EXIT_OK && received > 0) return resolve(Buffer.concat(chunks));
      const slow = performance.now() - startedAt > SLOW_FAILURE_MILLISECONDS;
      const refuse = (message: string) =>
        reject(slow ? new HarmfulImageException(message) : new BadRequestException(message));
      if (code === EXIT_UNREADABLE) return refuse(UNREADABLE);
      if (code === EXIT_TOO_MANY_PIXELS) return refuse('รูปมีขนาดกว้างยาวเกินไป');
      // เช่น โหลด sharp ไม่ได้ = ปัญหาของ server ไม่ใช่ของรูป
      logger.error(`Resize process exited with code ${code}`);
      reject(unavailable());
    });
  });
}

/** ตอนปิด api: ไม่ทิ้ง process ลูกไว้ */
export function stopResizing(): void {
  for (const child of running) child.kill('SIGKILL');
}

const unavailable = () => new ServiceUnavailableException('ย่อรูปไม่ได้ชั่วคราว กรุณาลองใหม่ภายหลัง');
