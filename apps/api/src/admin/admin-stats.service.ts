import { Injectable } from '@nestjs/common';
import {
  type AdminStats,
  bangkokMonthBounds,
  currentMonthInBangkok,
  monthRange,
} from '@expense/shared';
import { toDbDate } from '../common/db-date';
import { PrismaService } from '../prisma/prisma.service';

const USER = { role: 'USER' } as const;
const NOT_FINISHED = ['UPLOADED', 'PROCESSING'] as const;

/**
 * ตัวเลขรวมเท่านั้น ไม่มียอดเงิน (spec ข้อ 10 Admin v2.46) / นับใน DB ทั้งหมด ไม่ดึงแถวมานับในแอป (spec 11.1)
 * "เดือนนี้" = เดือนปัจจุบันตาม Asia/Bangkok
 */
@Injectable()
export class AdminStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<AdminStats> {
    const month = currentMonthInBangkok();
    const { start, end } = bangkokMonthBounds(month);
    const { from, to } = monthRange(month);
    const thisMonth = { gte: start, lt: end };
    // % AI นับสลิปที่ลบแล้วด้วย: อ่านไม่ได้แล้วผู้ใช้ลบทิ้งยังเป็นครั้งที่ AI พลาด
    const finishedThisMonth = { createdAt: thisMonth, status: { notIn: [...NOT_FINISHED] } };

    const [users, newUsersThisMonth, transactionsThisMonth, receipts, finished, read, lineLinked] =
      await Promise.all([
        this.prisma.user.groupBy({ by: ['status'], where: USER, _count: { _all: true } }),
        this.prisma.user.count({ where: { ...USER, createdAt: thisMonth } }),
        this.prisma.transaction.count({
          where: { deletedAt: null, date: { gte: toDbDate(from), lte: toDbDate(to) } },
        }),
        this.prisma.receipt.groupBy({
          by: ['status'],
          where: { deletedAt: null },
          _count: { _all: true },
        }),
        this.prisma.receipt.count({ where: finishedThisMonth }),
        this.prisma.receipt.count({ where: { ...finishedThisMonth, aiAmount: { not: null } } }),
        this.prisma.user.count({ where: { ...USER, lineUserId: { not: null } } }),
      ]);

    const usersWith = (status: string) =>
      users.find((row) => row.status === status)?._count._all ?? 0;
    const receiptsWith = (...statuses: string[]) =>
      receipts
        .filter((row) => statuses.includes(row.status))
        .reduce((sum, row) => sum + row._count._all, 0);
    const active = usersWith('ACTIVE');
    const suspended = usersWith('SUSPENDED');

    return {
      users: { total: active + suspended, active, suspended },
      newUsersThisMonth,
      transactionsThisMonth,
      receipts: {
        reading: receiptsWith(...NOT_FINISHED),
        extracted: receiptsWith('EXTRACTED'),
        failed: receiptsWith('FAILED'),
        confirmed: receiptsWith('CONFIRMED'),
      },
      // ปัดลง ให้ 100% หมายถึงอ่านสำเร็จทุกใบจริง / ยังไม่มีใบที่อ่านจบ → null แสดง "—"
      aiSuccessPercent: finished === 0 ? null : Math.floor((read * 100) / finished),
      lineLinked,
    };
  }
}
