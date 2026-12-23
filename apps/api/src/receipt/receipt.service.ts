import { randomUUIDv7 } from 'node:crypto';
import { HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { bangkokDayBounds, type Receipt, todayInBangkok } from '@expense/shared';
import { isUniqueViolation } from '../common/unique-violation';
import type { Env } from '../config/env';
import type { Prisma } from '../generated/prisma/client';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';
import { ReceiptStorage } from '../storage/receipt-storage';
import { checkReceiptImage } from './receipt-image';
import { RECEIPT_SELECT, toReceipt } from './receipt-response';

@Injectable()
export class ReceiptService {
  private readonly logger = new Logger(ReceiptService.name);
  private readonly dailyLimit: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ReceiptStorage,
    config: ConfigService<Env, true>,
  ) {
    this.dailyLimit = config.get('RECEIPT_DAILY_LIMIT', { infer: true });
  }

  /**
   * ลำดับตาม spec ข้อ 9: เช็คที่ถูกก่อน (env, id, ลิมิต) แล้วค่อยแตกรูปและส่ง R2
   * เช็ค id และลิมิตซ้ำหลังได้ lock เพราะคำขออื่นอาจบันทึกไประหว่างนั้น
   */
  async upload(userId: string, image: Buffer, requestedId?: string): Promise<Receipt> {
    this.storage.assertAvailable();
    const saved = requestedId && (await findSaved(this.prisma, userId, requestedId));
    if (saved) return saved;
    await this.assertUnderDailyLimit(this.prisma, userId, new Date());

    const { contentType, extension } = await checkReceiptImage(image);
    const id = requestedId ?? randomUUIDv7();
    const imageKey = `receipts/${userId}/${id}.${extension}`;
    // ห้ามย้ายเข้าไปใน transaction ข้างล่าง: จะถือ lock ของผู้ใช้ระหว่างรอ R2
    await this.storage.put(imageKey, image, contentType);

    try {
      return await this.save(userId, id, imageKey);
    } catch (error) {
      // ไม่ลบไฟล์: อาจเป็นไฟล์ของคำขอซ้ำที่เพิ่งสำเร็จ และส่งซ้ำด้วย id เดิมใช้ไฟล์นี้ต่อได้ (spec ข้อ 9)
      this.logger.warn(`Receipt not saved, file left in storage: ${imageKey}`);
      throw error;
    }
  }

  private save(userId: string, id: string, imageKey: string): Promise<Receipt> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const saved = await findSaved(tx, userId, id);
      if (saved) return saved;
      // อ่านเวลาหลังได้ lock และบันทึกค่าเดียวกัน คำขอที่รอข้ามเที่ยงคืนจึงนับในวันที่บันทึกจริง
      const createdAt = new Date();
      await this.assertUnderDailyLimit(tx, userId, createdAt);
      try {
        const data = { id, userId, imageKey, createdAt };
        return toReceipt(await tx.receipt.create({ data, select: RECEIPT_SELECT }));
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
