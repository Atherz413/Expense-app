import { randomUUIDv7 } from 'node:crypto';
import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  bangkokDayBounds,
  type ConfirmReceiptResult,
  type Paginated,
  type PaginationQuery,
  type Receipt,
  type ReceiptDetail,
  type ReceiptImageUrl,
  type ReceiptStatus,
  todayInBangkok,
  type TransactionInput,
} from '@expense/shared';
import { toPage, toSkipTake } from '../common/pagination';
import { isUniqueViolation } from '../common/unique-violation';
import type { Env } from '../config/env';
import type { Prisma } from '../generated/prisma/client';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';
import { ReceiptStorage } from '../storage/receipt-storage';
import { confirmReceipt } from './confirm-receipt';
import { NEWEST_RECEIPT_FIRST } from './pending-receipt';
import { checkReceiptImage } from './receipt-image';
import { HarmfulImageException, stopResizing } from './resize-in-child';
import {
  RECEIPT_DETAIL_SELECT,
  RECEIPT_SELECT,
  toReceipt,
  toReceiptDetail,
} from './receipt-response';
import { SlipReader } from './slip-reader';
import { UploadCooldown } from './upload-cooldown';
import { uploadInProgress } from './upload-in-progress';

@Injectable()
export class ReceiptService implements OnApplicationShutdown {
  private readonly logger = new Logger(ReceiptService.name);
  private readonly dailyLimit: number;
  /** ผู้ใช้ที่กำลังอัปโหลดอยู่ใน api เครื่องนี้ (spec ข้อ 9) */
  private readonly uploading = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ReceiptStorage,
    private readonly cooldown: UploadCooldown,
    private readonly reader: SlipReader,
    config: ConfigService<Env, true>,
  ) {
    this.dailyLimit = config.get('RECEIPT_DAILY_LIMIT', { infer: true });
  }

  onApplicationShutdown(): void {
    stopResizing();
  }

  async list(userId: string, query: PaginationQuery): Promise<Paginated<Receipt>> {
    const where = { userId, deletedAt: null };
    const [rows, total] = await Promise.all([
      this.prisma.receipt.findMany({
        where,
        select: RECEIPT_SELECT,
        orderBy: NEWEST_RECEIPT_FIRST,
        ...toSkipTake(query),
      }),
      this.prisma.receipt.count({ where }),
    ]);
    this.checkUnfinished(rows);
    return toPage(rows.map(toReceipt), total, query.limit);
  }

  async get(userId: string, id: string): Promise<ReceiptDetail> {
    const where = { id, userId, deletedAt: null };
    const row = await this.prisma.receipt.findFirst({ where, select: RECEIPT_DETAIL_SELECT });
    if (!row) throw notFound();
    this.checkUnfinished([row]);
    return toReceiptDetail(row);
  }

  confirm(userId: string, id: string, input: TransactionInput): Promise<ConfirmReceiptResult> {
    return confirmReceipt(this.prisma, userId, id, input);
  }

  private checkUnfinished(rows: { status: ReceiptStatus }[]): void {
    const unfinished = ({ status }: { status: ReceiptStatus }) =>
      status === 'UPLOADED' || status === 'PROCESSING';
    if (rows.some(unfinished)) this.reader.releaseStuckOnView();
  }

  /** ตรวจเจ้าของก่อนออก URL เสมอ เพราะใครมี URL ก็เปิดรูปได้ (spec ข้อ 9) */
  async imageUrl(userId: string, id: string): Promise<ReceiptImageUrl> {
    const where = { id, userId, deletedAt: null };
    const row = await this.prisma.receipt.findFirst({ where, select: { imageKey: true } });
    if (!row) throw notFound();
    const { url, expiresAt } = await this.storage.createViewUrl(row.imageKey);
    return { url, expiresAt: expiresAt.toISOString() };
  }

  /** อ่านสถานะหลังได้ lock ไม่งั้นอาจลบสลิปที่เพิ่งยืนยันไป / ไม่ลบไฟล์ใน R2 (spec ข้อ 7) */
  async delete(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const where = { id, userId, deletedAt: null };
      const row = await tx.receipt.findFirst({ where, select: { status: true } });
      if (!row) throw notFound();
      if (row.status === 'CONFIRMED') {
        throw new ConflictException('สลิปนี้ยืนยันแล้ว ลบได้จากรายการที่ผูกอยู่');
      }
      await tx.receipt.update({ where: { id }, data: { deletedAt: new Date() } });
    });
  }

  /** จองก่อนเช็ค id ซ้ำ: คำขอแรกที่ยังไม่จบไม่มีใน DB คำขอซ้อนจึงต้องได้ 409 ไม่ใช่ไปต่อ */
  async upload(userId: string, image: Buffer, requestedId?: string): Promise<Receipt> {
    if (this.uploading.has(userId)) {
      throw uploadInProgress();
    }
    this.uploading.add(userId);
    try {
      // การอัปโหลดของผู้ใช้คนนี้ทำทีละครั้งหลังจุดนี้ เช็คตรงนี้จึงไม่มีช่องให้รูปถัดไปเข้าคิวก่อนช่วงรอเริ่ม
      this.cooldown.assertNotWaiting(userId);
      return await this.uploadOne(userId, image, requestedId);
    } finally {
      this.uploading.delete(userId);
    }
  }

  /**
   * ลำดับตาม spec ข้อ 9: เช็คที่ถูกก่อน (env, id, ลิมิต) แล้วค่อยแตกรูปและส่ง R2
   * เช็ค id และลิมิตซ้ำหลังได้ lock เพราะคำขออื่นอาจบันทึกไประหว่างนั้น
   */
  private async uploadOne(userId: string, image: Buffer, requestedId?: string): Promise<Receipt> {
    this.storage.assertAvailable();
    const saved = requestedId && (await findSaved(this.prisma, userId, requestedId));
    if (saved) return saved;
    await this.assertUnderDailyLimit(this.prisma, userId, new Date());

    const { contentType, extension, resized } = await checkReceiptImage(image).catch(
      (error: unknown) => {
        if (error instanceof HarmfulImageException) this.cooldown.start(userId);
        throw error;
      },
    );
    const id = requestedId ?? randomUUIDv7();
    const imageKey = `receipts/${userId}/${id}.${extension}`;
    // ห้ามย้ายเข้าไปใน transaction ข้างล่าง: จะถือ lock ของผู้ใช้ระหว่างรอ R2
    await this.storage.put(imageKey, image, contentType);

    try {
      const { receipt, isNew } = await this.save(userId, id, imageKey);
      if (isNew) this.reader.start(id, userId, resized);
      return receipt;
    } catch (error) {
      // ไม่ลบไฟล์: อาจเป็นไฟล์ของคำขอซ้ำที่เพิ่งสำเร็จ และส่งซ้ำด้วย id เดิมใช้ไฟล์นี้ต่อได้ (spec ข้อ 9)
      this.logger.warn(`Receipt not saved, file left in storage: ${imageKey}`);
      throw error;
    }
  }

  private save(userId: string, id: string, imageKey: string) {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const saved = await findSaved(tx, userId, id);
      if (saved) return { receipt: saved, isNew: false };
      // อ่านเวลาหลังได้ lock และบันทึกค่าเดียวกัน คำขอที่รอข้ามเที่ยงคืนจึงนับในวันที่บันทึกจริง
      const createdAt = new Date();
      await this.assertUnderDailyLimit(tx, userId, createdAt);
      try {
        const data = { id, userId, imageKey, createdAt };
        const row = await tx.receipt.create({ data, select: RECEIPT_SELECT });
        return { receipt: toReceipt(row), isNew: true };
      } catch (error) {
        // ผู้ใช้อื่นใช้ id เดียวกันพร้อมกัน lockUser คนละแถวจึงมาชนกันที่ PK
        if (isUniqueViolation(error, 'Receipt')) throw notFound();
        throw error;
      }
    });
  }

  /** นับรวมสลิปที่ลบแล้ว กันอัปโหลดแล้วลบวน (spec ข้อ 10 F1) */
  private async assertUnderDailyLimit(tx: Prisma.TransactionClient, userId: string, now: Date) {
    const { start, end } = bangkokDayBounds(todayInBangkok(now));
    const uploaded = await tx.receipt.count({
      where: { userId, createdAt: { gte: start, lt: end } },
    });
    if (uploaded >= this.dailyLimit) {
      throw new HttpException(
        `อัปโหลดสลิปครบ ${this.dailyLimit} ใบของวันนี้แล้ว`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}

/** สลิปที่บันทึกด้วย id นี้แล้ว / ของคนอื่นหรือที่ลบแล้ว → 404 ไม่บอกว่ามีอยู่ (spec ข้อ 11) */
async function findSaved(tx: Prisma.TransactionClient, userId: string, id: string) {
  const row = await tx.receipt.findUnique({ where: { id }, select: RECEIPT_SELECT });
  if (!row) return null;
  if (row.userId !== userId || row.deletedAt) throw notFound();
  return toReceipt(row);
}

const notFound = () => new NotFoundException('ไม่พบสลิปนี้');
