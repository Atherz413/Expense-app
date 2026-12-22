import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { APP_TIME_ZONE, todayInBangkok } from '@expense/shared';
import { toDbDate } from '../common/db-date';
import { Prisma } from '../generated/prisma/client';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';
import { settleRounds } from './rounds';

@Injectable()
export class RecurringCron {
  private readonly logger = new Logger(RecurringCron.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * ลงบัญชีรอบที่ถึงกำหนด รวมรอบที่ตกหล่น (spec ข้อ 10 F2) รันซ้ำหรือพร้อมกันได้
   * main.ts เรียกอีก 1 ครั้งตอนเริ่ม จึงต้องไม่ throw ไม่งั้น api ล้ม
   */
  @Cron('5 0 * * *', { timeZone: APP_TIME_ZONE })
  async run(): Promise<void> {
    try {
      const today = todayInBangkok();
      for (const item of await this.findDueItems(today)) await this.settle(item, today);
    } catch (error) {
      this.logger.error(`หารายการประจำที่ถึงกำหนดไม่สำเร็จ (${errorCode(error)})`);
    }
  }

  private findDueItems(today: string) {
    const upcoming = { deletedAt: null, status: 'UPCOMING' as const };
    return this.prisma.recurringItem.findMany({
      where: {
        deletedAt: null,
        user: { status: 'ACTIVE' },
        OR: [
          { occurrences: { some: { ...upcoming, dueDate: { lte: toDbDate(today) } } } },
          { occurrences: { none: upcoming } },
        ],
      },
      select: { id: true, userId: true },
      orderBy: { id: 'asc' },
    });
  }

  /** แยก DB transaction ต่อรายการ รายการหนึ่งพังไม่ทำให้รายการอื่นไม่ถูกลง */
  private async settle({ id, userId }: { id: string; userId: string }, today: string) {
    try {
      await this.prisma.$transaction(async (tx) => {
        await lockUser(tx, userId);
        // อ่านใหม่หลัง lock: ผู้ใช้อาจเพิ่งแก้ ลบ หรือถูกระงับ
        const item = await tx.recurringItem.findFirst({
          where: { id, deletedAt: null, user: { status: 'ACTIVE' } },
        });
        if (item) await settleRounds(tx, item, today);
      });
    } catch (error) {
      this.logger.error(`ลงบัญชีรายการประจำ ${id} ไม่สำเร็จ (${errorCode(error)})`);
    }
  }
}

/** ไม่เขียน error.message ลง log เพราะข้อความของ Prisma อาจมีชื่อรายการและยอดเงิน */
function errorCode(error: unknown): string {
  if (error instanceof Prisma.PrismaClientKnownRequestError) return error.code;
  return error instanceof Error ? error.name : 'unknown';
}
