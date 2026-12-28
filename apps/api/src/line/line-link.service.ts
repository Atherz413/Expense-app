import { randomInt } from 'node:crypto';
import { ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { type LineLink, todayInBangkok } from '@expense/shared';
import { fromDbDate, toDbDate } from '../common/db-date';
import { isUniqueViolation } from '../common/unique-violation';
import type { Prisma } from '../generated/prisma/client';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';
import { markNotified } from '../recurring/line-notified';
import { LineClient } from './line-client';

const CODE_LIFETIME_MS = 10 * 60_000;
/** มี 1 ล้านแบบ ชนติดกันเท่านี้แปลว่ามีอย่างอื่นผิด */
const MAX_CODE_TRIES = 5;

export type LinkResult = 'linked' | 'invalid-code' | 'already-linked' | 'used-by-another-account';

@Injectable()
export class LineLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly line: LineClient,
  ) {}

  async get(userId: string): Promise<LineLink> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { lineUserId: true, lineLinkCode: true, lineLinkCodeExpiresAt: true },
    });
    const isLinked = user.lineUserId !== null;
    const { lineLinkCode: value, lineLinkCodeExpiresAt: expiresAt } = user;
    const isUsable =
      this.line.isEnabled && !isLinked && value && expiresAt && expiresAt > new Date();
    return {
      isAvailable: this.line.isEnabled,
      isLinked,
      addFriendUrl: this.line.addFriendUrl,
      code: isUsable ? { value, expiresAt: expiresAt.toISOString() } : null,
    };
  }

  /** รหัสใหม่เขียนทับรหัสเดิม รหัสเดิมจึงใช้ไม่ได้ทันที */
  async requestCode(userId: string): Promise<LineLink> {
    if (!this.line.isEnabled) {
      throw new ServiceUnavailableException('ยังผูก LINE ไม่ได้ในขณะนี้');
    }
    await this.saveNewCode(userId);
    return this.get(userId);
  }

  private async saveNewCode(userId: string, triesLeft = MAX_CODE_TRIES): Promise<void> {
    try {
      const { count } = await this.prisma.user.updateMany({
        where: { id: userId, lineUserId: null },
        data: {
          lineLinkCode: randomInt(1_000_000).toString().padStart(6, '0'),
          lineLinkCodeExpiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
        },
      });
      if (count === 0) throw new ConflictException('ผูก LINE อยู่แล้ว ยกเลิกการผูกก่อน');
    } catch (error) {
      if (!isUniqueViolation(error, 'User') || triesLeft <= 1) throw error;
      await this.saveNewCode(userId, triesLeft - 1);
    }
  }

  async unlink(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { lineUserId: null, lineLinkCode: null, lineLinkCodeExpiresAt: null },
    });
  }

  /** ผู้ใช้บล็อก OA */
  async unlinkLineAccount(lineUserId: string): Promise<void> {
    await this.prisma.user.updateMany({ where: { lineUserId }, data: { lineUserId: null } });
  }

  /** รหัสที่พิมพ์ในแชท */
  async linkByCode(code: string, lineUserId: string): Promise<LinkResult> {
    const usable = {
      lineLinkCode: code,
      lineLinkCodeExpiresAt: { gt: new Date() },
      lineUserId: null,
      status: 'ACTIVE',
    } satisfies Prisma.UserWhereInput;
    const [owner, linked] = await Promise.all([
      this.prisma.user.findFirst({ where: usable, select: { id: true } }),
      this.prisma.user.findUnique({ where: { lineUserId }, select: { id: true } }),
    ]);
    if (!owner) return linked ? 'already-linked' : 'invalid-code';
    if (linked) return 'used-by-another-account';
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockUser(tx, owner.id);
        // เช็คเงื่อนไขซ้ำในคำสั่งที่เขียน: อีกแชทอาจใช้รหัสเดียวกันไปก่อน หรือบัญชีเพิ่งถูกระงับ
        const { count } = await tx.user.updateMany({
          where: { id: owner.id, ...usable },
          data: { lineUserId, lineLinkCode: null, lineLinkCodeExpiresAt: null },
        });
        if (count === 0) return 'invalid-code';
        await skipEarlierRounds(tx, owner.id);
        return 'linked';
      });
    } catch (error) {
      if (isUniqueViolation(error, 'User')) return 'used-by-another-account';
      throw error;
    }
  }
}

/**
 * รอบที่เกิดก่อนผูกไม่ส่ง LINE ไม่งั้นงาน 09:00 ส่งของเก่าทุกเดือนรวดเดียว (spec ข้อ 10 F2)
 * ใส่แถวตามวันโดยไม่ดูสถานะ เพราะรอบที่ถึงกำหนดแล้วอาจยังรอ cron ลงบัญชี
 */
async function skipEarlierRounds(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  const today = todayInBangkok();
  const rounds = await tx.recurringOccurrence.findMany({
    where: {
      deletedAt: null,
      recurringItem: { userId },
      OR: [{ status: 'PAID' }, { dueDate: { lte: toDbDate(today) } }],
    },
    select: { id: true, dueDate: true },
  });
  await markNotified(
    tx,
    rounds.flatMap(({ id: occurrenceId, dueDate }) => [
      { occurrenceId, type: 'AUTO_PAID' as const },
      // บิลที่ครบกำหนดวันนี้ยังไม่เลยกำหนด พรุ่งนี้ยังต้องเตือน
      ...(fromDbDate(dueDate) < today ? [{ occurrenceId, type: 'OVERDUE' as const }] : []),
    ]),
  );
}
