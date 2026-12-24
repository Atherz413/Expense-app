import { createHash, createHmac, randomBytes, randomUUIDv7 } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import type { Prisma, User } from '../generated/prisma/client';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';

const LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const GRACE_PERIOD_MS = 30 * 1000;

type Transaction = Prisma.TransactionClient;

/** sessionId คือ id ของแถวแรกของ login นั้น แถวนี้หายไป = login นั้นจบแล้ว */
export type IssuedRefreshToken = { refreshToken: string; sessionId: string };

/**
 * กฎทั้งหมดอยู่ใน spec ข้อ 11
 * - token = "{sessionId}.{ค่าลับ}" ใบแรกสุ่ม ใบถัดไปคำนวณจากใบก่อนหน้า
 *   ใช้ใบเก่าซ้ำในช่วงผ่อนผันจึงได้ใบเดิม ไม่แตกเป็นสองสาย
 * - revokedAt แปลว่า "ถูกหมุนแล้ว" อย่างเดียว การยกเลิกแบบอื่นลบแถวทิ้ง
 * - ทุกคำสั่งล็อกแถว User ก่อน ให้คำสั่งที่มาพร้อมกันทำทีละคำสั่ง
 */
@Injectable()
export class RefreshTokenService {
  private readonly logger = new Logger(RefreshTokenService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async startSession(tx: Transaction, userId: string): Promise<IssuedRefreshToken> {
    const sessionId = randomUUIDv7();
    const refreshToken = `${sessionId}.${randomBytes(32).toString('base64url')}`;
    await tx.refreshToken.create({
      data: {
        id: sessionId,
        userId,
        tokenHash: hashToken(refreshToken),
        expiresAt: expiryFromNow(),
      },
    });
    return { refreshToken, sessionId };
  }

  /** คืน null ถ้า token ใช้ไม่ได้ ห้าม throw ใน transaction เพราะการลบ token ที่ถูกขโมยจะถูก rollback */
  async rotate(token: string): Promise<(IssuedRefreshToken & { user: User }) | null> {
    const tokenHash = hashToken(token);
    const sessionId = readSessionId(token);
    if (!sessionId) return null;

    return this.withLockedOwner(tokenHash, async (tx, userId) => {
      const row = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: true },
      });
      const now = Date.now();
      if (!row || row.expiresAt.getTime() <= now || row.user.status !== 'ACTIVE') return null;
      if (!(await tx.refreshToken.findUnique({ where: { id: sessionId } }))) return null;

      if (row.revokedAt && now - row.revokedAt.getTime() > GRACE_PERIOD_MS) {
        await tx.refreshToken.deleteMany({ where: { userId } });
        this.logger.warn(`Refresh token reuse detected, logged out every device of user ${userId}`);
        return null;
      }

      const refreshToken = row.revokedAt
        ? await this.findNewest(tx, token)
        : await this.createNext(tx, token, { userId, sessionId });
      return refreshToken ? { user: row.user, refreshToken, sessionId } : null;
    });
  }

  /** ระงับบัญชี: ลบทุกแถว ทั้ง refresh และ access token ของทุกเครื่องใช้ไม่ได้ทันที / ผู้เรียกต้องล็อกแถว User ใน tx นี้แล้ว */
  async revokeAllSessions(tx: Transaction, userId: string): Promise<void> {
    await tx.refreshToken.deleteMany({ where: { userId } });
  }

  /** logout เฉพาะเครื่องนี้ แถวแรกหายไป ทั้ง refresh และ access token ของ login นี้จึงใช้ไม่ได้ทันที */
  async endSession(token: string): Promise<void> {
    const tokenHash = hashToken(token);
    const sessionId = readSessionId(token);
    if (!sessionId) return;
    await this.withLockedOwner(tokenHash, (tx, userId) =>
      tx.refreshToken.deleteMany({ where: { userId, OR: [{ tokenHash }, { id: sessionId }] } }),
    );
  }

  private async createNext(
    tx: Transaction,
    token: string,
    { userId, sessionId }: { userId: string; sessionId: string },
  ): Promise<string> {
    const next = this.computeNext(token);
    const expiresAt = expiryFromNow();
    await tx.refreshToken.update({
      where: { tokenHash: hashToken(token) },
      data: { revokedAt: new Date() },
    });
    await tx.refreshToken.create({ data: { userId, tokenHash: hashToken(next), expiresAt } });
    // แถวแรกต้องอยู่ตราบที่ login นี้ยังใช้อยู่ ไม่งั้น cron จะลบทิ้งเมื่อครบ 7 วันแล้วผู้ใช้หลุด
    await tx.refreshToken.update({ where: { id: sessionId }, data: { expiresAt } });
    return next;
  }

  /** ช่วงผ่อนผัน: หาใบล่าสุดที่มีอยู่แล้วเท่านั้น ไม่เจอ (เช่น logout ไปแล้ว) ห้ามสร้างใหม่ */
  private async findNewest(tx: Transaction, token: string): Promise<string | null> {
    const next = this.computeNext(token);
    const row = await tx.refreshToken.findUnique({ where: { tokenHash: hashToken(next) } });
    if (!row) return null;
    return row.revokedAt ? this.findNewest(tx, next) : next;
  }

  private computeNext(token: string): string {
    const secret = this.config.get('REFRESH_TOKEN_SECRET', { infer: true });
    const value = createHmac('sha256', secret).update(token).digest('base64url');
    return `${readSessionId(token)}.${value}`;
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

const expiryFromNow = () => new Date(Date.now() + LIFETIME_MS);

/** เชื่อค่านี้ได้หลังเจอ hash ของ token ทั้งใบใน DB แล้วเท่านั้น */
function readSessionId(token: string): string | null {
  const separator = token.indexOf('.');
  return separator > 0 ? token.slice(0, separator) : null;
}

/** ค่าลับ 256 bit จึงใช้ SHA-256 ได้ และต้องค้นด้วยค่านี้ได้ (bcrypt ค้นไม่ได้) */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
