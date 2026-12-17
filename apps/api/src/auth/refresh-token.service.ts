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
    const now = Date.now();
    await tx.refreshToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        // ใช้นาฬิกาเดียวกับ revokedAt เพราะ revoke() เทียบสองค่านี้กัน
        createdAt: new Date(now),
        expiresAt: new Date(now + LIFETIME_MS),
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
        await this.handleReuse(tx, userId);
        return null;
      }
      return { user: row.user, refreshToken: await this.issue(tx, userId) };
    });
  }

  /**
   * logout เฉพาะเครื่องนี้ ลบแถวที่เพิ่งถูกหมุนด้วย
   * ไม่งั้นแท็บที่ยังถือใบก่อนหน้าจะใช้ช่วงผ่อนผันกลับเข้าระบบเอง
   */
  async revoke(token: string): Promise<void> {
    const tokenHash = hashToken(token);
    await this.withLockedOwner(tokenHash, async (tx, userId) => {
      const graceStart = new Date(Date.now() - GRACE_PERIOD_MS);
      const row = await tx.refreshToken.findUnique({ where: { tokenHash } });
      if (row?.revokedAt && row.revokedAt < graceStart) {
        await this.handleReuse(tx, userId);
        return null;
      }
      await tx.refreshToken.deleteMany({
        where: {
          userId,
          OR: [
            { tokenHash },
            { revokedAt: { gte: graceStart } },
            // ใบที่ส่งมาเพิ่งถูกหมุน แปลว่าใบใหม่ยังส่งไม่ถึงเบราว์เซอร์ ต้องลบใบใหม่นั้นด้วย
            ...(row?.revokedAt ? [{ createdAt: { gte: row.revokedAt } }] : []),
          ],
        },
      });
      return null;
    });
  }

  async deleteAll(tx: Transaction, userId: string): Promise<void> {
    await tx.refreshToken.deleteMany({ where: { userId } });
  }

  /** ใบที่ถูกหมุนไปนานแล้วโผล่มาอีก แปลว่ามีคนอื่นถือสำเนาอยู่ */
  private async handleReuse(tx: Transaction, userId: string): Promise<void> {
    await this.deleteAll(tx, userId);
    this.logger.warn(`Refresh token reuse detected, logged out every device of user ${userId}`);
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
