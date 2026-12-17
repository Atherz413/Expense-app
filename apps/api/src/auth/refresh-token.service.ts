import { createHash, randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import type { Prisma, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const GRACE_PERIOD_MS = 30 * 1000;

type Transaction = Prisma.TransactionClient;

/**
 * spec ข้อ 11: revokedAt แปลว่า "ถูกหมุนแล้ว" อย่างเดียว การยกเลิกแบบอื่นทุกแบบลบแถวทิ้ง
 * ทุกคำสั่งที่เปลี่ยน token ล็อกแถว User ก่อน ให้คำสั่งที่มาพร้อมกันทำทีละคำสั่ง
 */
@Injectable()
export class RefreshTokenService {
  private readonly logger = new Logger(RefreshTokenService.name);

  constructor(private readonly prisma: PrismaService) {}

  async issue(tx: Transaction, userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await tx.refreshToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + LIFETIME_MS),
      },
    });
    return token;
  }

  /** คืน null ถ้า token ใช้ไม่ได้ ห้าม throw ใน transaction เพราะการลบ token ที่ถูกขโมยจะถูก rollback */
  async rotate(token: string): Promise<{ user: User; refreshToken: string } | null> {
    const tokenHash = hashToken(token);
    return this.withLockedOwner(tokenHash, async (tx, userId) => {
      const row = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });
      const now = Date.now();
      if (!row || row.expiresAt.getTime() <= now || row.user.status !== 'ACTIVE') return null;

      if (row.revokedAt === null) {
        await tx.refreshToken.update({ where: { tokenHash }, data: { revokedAt: new Date(now) } });
      } else if (now - row.revokedAt.getTime() > GRACE_PERIOD_MS) {
        // ใบที่ถูกหมุนไปนานแล้วโผล่มาอีก แปลว่ามีคนอื่นถือสำเนาอยู่
        await this.deleteAll(tx, userId);
        this.logger.warn(`Refresh token reuse detected, logged out every device of user ${userId}`);
        return null;
      }
      return { user: row.user, refreshToken: await this.issue(tx, userId) };
    });
  }

  /**
   * logout ทุกเครื่อง (spec ข้อ 11) ลบเฉพาะใบที่ส่งมาไม่พอ เพราะใบที่แยกออกไปในช่วงผ่อนผัน
   * ไม่มีอะไรใน DB บอกว่ามาจาก login เดียวกัน
   */
  async revokeAll(token: string): Promise<void> {
    await this.withLockedOwner(hashToken(token), (tx, userId) => this.deleteAll(tx, userId));
  }

  async deleteAll(tx: Transaction, userId: string): Promise<void> {
    await tx.refreshToken.deleteMany({ where: { userId } });
  }

  private async withLockedOwner<T>(
    tokenHash: string,
    work: (tx: Transaction, userId: string) => Promise<T>,
  ): Promise<T | null> {
    const owner = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { userId: true },
    });
    if (!owner) return null;
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, owner.userId);
      return work(tx, owner.userId);
    });
  }
}

export async function lockUser(tx: Transaction, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
}

/** token สุ่ม 256 bit จึงใช้ SHA-256 ได้ และต้องค้นด้วยค่านี้ได้ (bcrypt ค้นไม่ได้) */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
