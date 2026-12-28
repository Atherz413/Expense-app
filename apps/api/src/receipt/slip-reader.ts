import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { isBeingRead, MAX_SLIP_RETRIES, type Receipt, todayInBangkok } from '@expense/shared';
import { SlipAi, SlipAiError, type SlipTokens } from '../ai/slip-ai';
import { toDbDate } from '../common/db-date';
import { errorCode } from '../common/error-code';
import type { Prisma } from '../generated/prisma/client';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';
import { untilAborted } from '../common/until-aborted';
import { ReceiptStorage, StoredFileError } from '../storage/receipt-storage';
import { resizeForAi } from './receipt-image';
import { RECEIPT_SELECT, toReceipt } from './receipt-response';
import { type SlipFields, toSlipFields } from './slip-fields';

const MAX_PLACES = 4;
const MAX_PLACES_PER_USER = 2;
/** รวมโหลดจาก R2 รอคิวย่อ ย่อ และ Claude (spec ข้อ 6.1) */
const MAX_READING_MILLISECONDS = 30_000;
/** นานกว่าเวลาอ่านสูงสุดพอให้เขียนผลเสร็จ เกินนี้แปลว่า api ปิดกลางทางหรือเขียนผลไม่สำเร็จ */
const STUCK_MILLISECONDS = 60_000;
const VIEW_CHECK_MILLISECONDS = 10_000;
const MAX_CATEGORIES = 100;

const NO_FIELDS = { aiAmount: null, aiDate: null, aiMerchant: null, aiCategoryId: null };
/** หมวดที่ AI เดาได้ ต้องเลือกได้จริงในฟอร์มยืนยัน (spec ข้อ 10 F1) */
const guessable = (userId: string) => ({
  userId,
  type: 'EXPENSE' as const,
  isProtected: false,
  deletedAt: null,
});

type Place = { receiptId: string; userId: string };
/** retryCount บอกว่าเป็นรอบไหน ผลของรอบเก่าจึงไม่ทับรอบใหม่ */
type Reading = Place & { retryCount: number; imageKey: string };
type Outcome = { problem: string; fields?: SlipFields; status?: number; tokens?: SlipTokens };

/**
 * อ่านสลิปเบื้องหลังใน process ของ api (spec ข้อ 6.1, 9) สถานะใน DB คือคิว: UPLOADED = รออ่าน
 * memory เก็บแค่ว่าช่องไหนไม่ว่าง api ปิดกลางทางจึงไม่มีใบไหนหาย
 */
@Injectable()
export class SlipReader implements OnModuleDestroy {
  private readonly logger = new Logger(SlipReader.name);
  private readonly places = new Set<Place>();
  private readonly jobs = new Set<Promise<void>>();
  private readonly closing = new AbortController();
  private lastViewCheck = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ReceiptStorage,
    private readonly ai: SlipAi,
  ) {}

  /** ยกเลิกคำขอ Claude ทันที ใบที่ค้างถูกปลดตอนเปิด api ครั้งหน้า / PrismaService ปิดทีหลังตัวนี้ */
  async onModuleDestroy(): Promise<void> {
    this.closing.abort();
    await this.idle();
  }

  /** เรียกหลังบันทึกสลิปใหม่ ไม่ต้องรอ / ไม่มีช่องว่าง → ทิ้งรูป แล้วโหลดจาก R2 ตอนถึงคิว */
  start(receiptId: string, userId: string, resized: Buffer): void {
    const place = this.takePlace(receiptId, userId);
    if (place) this.run(this.claimAndRead(place, resized));
  }

  /** นับครั้งตอนเริ่มอ่าน ช่องเต็มจึงไม่เสียสิทธิ์ และกดพร้อมกัน 2 ครั้งนับ 1 */
  async retry(userId: string, receiptId: string): Promise<Receipt> {
    let place: Place | null = null;
    try {
      const { receipt, reading } = await this.prisma.$transaction(async (tx) => {
        await lockUser(tx, userId);
        const row = await tx.receipt.findFirst({
          where: { id: receiptId, userId, deletedAt: null },
          select: { ...RECEIPT_SELECT, retryCount: true, imageKey: true },
        });
        if (!row) throw new NotFoundException('ไม่พบสลิปนี้');
        if (isBeingRead(row)) return { receipt: toReceipt(row) };
        assertRetryable(row);
        if (!(await isActive(tx, userId))) throw new UnauthorizedException('กรุณาเข้าสู่ระบบ');
        place = this.takePlace(receiptId, userId);
        if (!place) {
          throw new ServiceUnavailableException('กำลังอ่านสลิปหลายใบอยู่ กรุณาลองใหม่อีกครั้ง');
        }
        const retryCount = row.retryCount + 1;
        const updated = await tx.receipt.update({
          where: { id: receiptId },
          data: { status: 'PROCESSING', retryCount },
          select: RECEIPT_SELECT,
        });
        const reading: Reading = { receiptId, userId, retryCount, imageKey: row.imageKey };
        return { receipt: toReceipt(updated), reading };
      });
      if (place && reading) this.run(this.readInPlace(place, reading));
      return receipt;
    } catch (error) {
      if (place) this.places.delete(place);
      throw error;
    }
  }

  /** ปลดใบที่ค้างแล้วหยิบใบที่รออยู่ ไม่ throw (main.ts เรียกได้เลย) / ไม่อ่านใบที่ค้างซ้ำเอง เพราะอาจจ่ายเงินไปแล้ว */
  async releaseStuck(): Promise<void> {
    try {
      const stuck = {
        status: 'PROCESSING' as const,
        updatedAt: { lt: new Date(Date.now() - STUCK_MILLISECONDS) },
        deletedAt: null,
      };
      const rows = await this.prisma.receipt.findMany({
        where: stuck,
        select: { id: true, userId: true },
      });
      for (const { id, userId } of rows) {
        await this.prisma.$transaction(async (tx) => {
          await lockUser(tx, userId);
          const data = { status: 'FAILED' as const, ...NO_FIELDS };
          const { count } = await tx.receipt.updateMany({ where: { id, ...stuck }, data });
          if (count > 0) this.logger.warn(`Slip ${id}: released, reading never finished`);
        });
      }
      await this.fillPlaces();
    } catch (error) {
      this.logger.error(`Waiting slips not checked (${errorCode(error)})`);
    }
  }

  /** มีคนเปิดดูสลิปที่ยังอ่านไม่จบ หน้าเว็บ poll ทุก 2 วินาทีจึงต้องจำกัดความถี่ */
  releaseStuckOnView(): void {
    const now = Date.now();
    if (now - this.lastViewCheck < VIEW_CHECK_MILLISECONDS) return;
    this.lastViewCheck = now;
    this.run(this.releaseStuck());
  }

  /** รอจนไม่มีงานเบื้องหลังเหลือ */
  async idle(): Promise<void> {
    while (this.jobs.size > 0) await Promise.all(this.jobs);
  }

  /** งานทุกตัวจับ error เองแล้ว จึงไม่มี unhandled rejection ที่ทำให้ api ล้ม */
  private run(job: Promise<void>): void {
    this.jobs.add(job);
    void job.finally(() => this.jobs.delete(job));
  }

  private takePlace(receiptId: string, userId: string): Place | null {
    if (this.closing.signal.aborted || this.places.size >= MAX_PLACES) return null;
    if (this.fullUsers().includes(userId)) return null;
    const place = { receiptId, userId };
    this.places.add(place);
    return place;
  }

  private fullUsers(): string[] {
    const users = [...this.places].map((place) => place.userId);
    return users.filter(
      (userId) => users.filter((other) => other === userId).length >= MAX_PLACES_PER_USER,
    );
  }

  /** ใบเก่าสุดก่อน ข้ามผู้ใช้ที่เต็มโควตา / ทุกรอบเงื่อนไขของ query เปลี่ยนตามช่องที่จองแล้ว จึงไม่วนไม่จบ */
  private async fillPlaces(): Promise<void> {
    while (!this.closing.signal.aborted && this.places.size < MAX_PLACES) {
      const next = await this.prisma.receipt.findFirst({
        where: {
          id: { notIn: [...this.places].map((place) => place.receiptId) },
          userId: { notIn: this.fullUsers() },
          status: 'UPLOADED',
          deletedAt: null,
          user: { status: 'ACTIVE' },
        },
        select: { id: true, userId: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      if (!next) return;
      const place = this.takePlace(next.id, next.userId);
      if (place) this.run(this.claimAndRead(place));
    }
  }

  private async claimAndRead(place: Place, resized?: Buffer): Promise<void> {
    let reading: Reading | null;
    try {
      reading = await this.claim(place);
    } catch (error) {
      // ไม่หยิบใบถัดไปต่อ: DB ใช้ไม่ได้ ใบเดิมจะถูกหยิบวนไม่หยุด
      this.places.delete(place);
      this.logger.error(`Slip ${place.receiptId}: not started (${errorCode(error)})`);
      return;
    }
    if (reading) return this.readInPlace(place, reading, resized);
    this.places.delete(place);
    await this.releaseStuck();
  }

  /** ได้ 1 แถว = ได้สิทธิ์อ่าน / null = มีคนอ่านแล้ว ถูกลบ หรือผู้ใช้ไม่ ACTIVE */
  private claim({ receiptId, userId }: Place): Promise<Reading | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      if (!(await isActive(tx, userId))) return null;
      const [row] = await tx.receipt.updateManyAndReturn({
        where: { id: receiptId, userId, status: 'UPLOADED', deletedAt: null },
        data: { status: 'PROCESSING' },
        select: { retryCount: true, imageKey: true },
      });
      return row ? { receiptId, userId, ...row } : null;
    });
  }

  /** ใบเป็น PROCESSING แล้ว / คืนช่องเสมอ แม้เขียนผลไม่สำเร็จ แล้วหยิบใบถัดไป */
  private async readInPlace(place: Place, reading: Reading, resized?: Buffer): Promise<void> {
    const startedAt = performance.now();
    try {
      const outcome = await this.read(reading, resized);
      if (this.closing.signal.aborted) return;
      this.logOutcome(reading.receiptId, outcome, performance.now() - startedAt);
      await this.save(reading, outcome.fields);
    } catch (error) {
      this.logger.error(`Slip ${reading.receiptId}: result not saved (${errorCode(error)})`);
    } finally {
      this.places.delete(place);
    }
    await this.releaseStuck();
  }

  /** ไม่ throw และไม่ถือ lock ของ DB ระหว่างรอ R2 หรือ Claude */
  private async read({ userId, imageKey }: Reading, resized?: Buffer): Promise<Outcome> {
    const timeout = AbortSignal.timeout(MAX_READING_MILLISECONDS);
    const signal = AbortSignal.any([timeout, this.closing.signal]);
    try {
      const image = resized ?? (await this.loadImage(imageKey, signal));
      const query = this.prisma.category.findMany({
        where: guessable(userId),
        select: { id: true, name: true },
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
        take: MAX_CATEGORIES,
      });
      // Prisma ไม่รับ signal ถ้า DB ค้างต้องเลิกรอเอง ไม่งั้นช่องอ่านไม่ถูกคืน (spec ข้อ 9)
      const categories = await untilAborted(query, signal);
      const names = categories.map((category) => category.name);
      const { slip, tokens } = await this.ai.read(image, names, signal);
      const ids = categories.map((category) => category.id);
      const fields = toSlipFields(slip, ids, todayInBangkok());
      return fields ? { problem: 'ok', fields, tokens } : { problem: 'not-readable', tokens };
    } catch (error) {
      if (signal.aborted) return { problem: 'timeout' };
      if (error instanceof SlipAiError || error instanceof StoredFileError) return error;
      return { problem: error instanceof BadImageError ? 'bad-image' : errorCode(error) };
    }
  }

  private async loadImage(imageKey: string, signal: AbortSignal): Promise<Buffer> {
    const stored = await this.storage.get(imageKey, signal);
    return resizeForAi(stored, signal).catch(() => {
      throw new BadImageError();
    });
  }

  /** ลบสลิปแล้ว หรือมีรอบใหม่แล้ว → ไม่เขียนอะไร */
  private save({ receiptId, userId, retryCount }: Reading, fields?: SlipFields): Promise<void> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      await tx.receipt.updateMany({
        where: { id: receiptId, status: 'PROCESSING', retryCount, deletedAt: null },
        data: fields
          ? { status: 'EXTRACTED', ...(await toColumns(tx, userId, fields)) }
          : { status: 'FAILED', ...NO_FIELDS },
      });
    });
  }

  /** ห้ามเพิ่มข้อความจาก AI ตำแหน่งไฟล์ หรือ error.message (spec ข้อ 9) */
  private logOutcome(receiptId: string, { problem, status, tokens }: Outcome, took: number) {
    const parts = [problem, status && `HTTP ${status}`, `${Math.round(took)} ms`];
    if (tokens) parts.push(`tokens ${tokens.input} in ${tokens.output} out`);
    const line = `Slip ${receiptId}: ${parts.filter(Boolean).join(', ')}`;
    if (problem === 'ok') this.logger.log(line);
    else this.logger.warn(line);
  }
}

class BadImageError extends Error {}

function assertRetryable({ status, retryCount }: { status: string; retryCount: number }): void {
  if (status !== 'FAILED') throw new ConflictException('สลิปนี้อ่านสำเร็จแล้ว');
  if (retryCount >= MAX_SLIP_RETRIES) {
    throw new BadRequestException(`ลองใหม่ครบ ${MAX_SLIP_RETRIES} ครั้งแล้ว กรุณากรอกเอง`);
  }
}

const isActive = async (tx: Prisma.TransactionClient, userId: string) =>
  (await tx.user.count({ where: { id: userId, status: 'ACTIVE' } })) > 0;

/** เช็คหมวดซ้ำใต้ lock เพราะอาจถูกลบระหว่างรอ AI */
async function toColumns(tx: Prisma.TransactionClient, userId: string, fields: SlipFields) {
  const category =
    fields.categoryId &&
    (await tx.category.findFirst({
      where: { id: fields.categoryId, ...guessable(userId) },
      select: { id: true },
    }));
  return {
    aiAmount: fields.amount,
    aiDate: toDbDate(fields.date),
    aiMerchant: fields.merchant,
    aiCategoryId: category ? category.id : null,
  };
}
