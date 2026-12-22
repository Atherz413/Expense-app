import { Injectable } from '@nestjs/common';
import {
  addDays,
  type CategoryBreakdown,
  type HomeBadges,
  monthRange,
  type MonthSummary,
  type OccurrenceRow,
  type PendingReceipts,
  type RecurringOverview,
  todayInBangkok,
  TOP_CATEGORY_COUNT,
  WIDGET_ROW_LIMIT,
} from '@expense/shared';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const ZERO = new Prisma.Decimal(0);

/** วันที่ "YYYY-MM-DD" → ค่าที่ Prisma ใช้กับคอลัมน์ date (เที่ยงคืน UTC ของวันนั้น) */
const toDbDate = (date: string) => new Date(date);
const fromDbDate = (date: Date) => date.toISOString().slice(0, 10);

/** รายการปัจจุบันของผู้ใช้: ไม่นับที่ลบแล้ว (spec ข้อ 7) */
const liveTransactions = (userId: string, month: string): Prisma.TransactionWhereInput => {
  const { from, to } = monthRange(month);
  return { userId, deletedAt: null, date: { gte: toDbDate(from), lte: toDbDate(to) } };
};

/** รอบที่ยังนับ: ตัวรอบและแม่แบบยังไม่ถูกลบ / ไม่มี userId ในรอบ จึงกรองผ่านแม่แบบ */
const liveOccurrences = (userId: string): Prisma.RecurringOccurrenceWhereInput => ({
  deletedAt: null,
  recurringItem: { userId, deletedAt: null },
});

const PENDING_RECEIPT = { status: { in: ['EXTRACTED' as const, 'FAILED' as const] } };

/** ทุก widget คิดใน DB ด้วย aggregate ไม่ดึงทุกรายการมาคิดในแอป (spec ข้อ 11.1 Performance) */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** Widget A และหลอดบน Home: Transaction ทุก source รวม "ไม่ระบุหมวด" (spec ข้อ 10 Home) */
  async summary(userId: string, month: string): Promise<MonthSummary> {
    const where = liveTransactions(userId, month);
    const [byType, fixed] = await Promise.all([
      this.prisma.transaction.groupBy({ by: ['type'], where, _sum: { amount: true } }),
      this.prisma.transaction.aggregate({
        where: { ...where, type: 'EXPENSE', category: { costType: 'FIXED' } },
        _sum: { amount: true },
      }),
    ]);
    const sumOf = (type: string) => byType.find((row) => row.type === type)?._sum.amount ?? ZERO;
    const [income, expense] = [sumOf('INCOME'), sumOf('EXPENSE')];
    const fixedExpense = fixed._sum.amount ?? ZERO;
    return {
      income: income.toFixed(2),
      expense: expense.toFixed(2),
      balance: income.minus(expense).toFixed(2),
      fixedExpense: fixedExpense.toFixed(2),
      // หมวดรายจ่ายมี costType เสมอ (CHECK ใน DB) ที่ไม่ใช่ FIXED จึงเป็น FLEXIBLE
      flexibleExpense: expense.minus(fixedExpense).toFixed(2),
    };
  }

  /** Widget B: 5 หมวดที่ใช้มากที่สุด ยอดเท่ากันใช้ลำดับเดิม ที่เหลือรวมเป็นแถวเดียว */
  async categories(userId: string, month: string): Promise<CategoryBreakdown> {
    const sums = await this.prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { ...liveTransactions(userId, month), type: 'EXPENSE' },
      _sum: { amount: true },
    });
    const categories = await this.prisma.category.findMany({
      // id มาจากรายการของผู้ใช้คนนี้อยู่แล้ว ใส่ userId กันพลาดอีกชั้น (ไม่กรอง deletedAt: หมวดที่ลบแล้วยังต้องมีชื่อ)
      where: { userId, id: { in: sums.map((row) => row.categoryId) } },
      select: { id: true, name: true, isProtected: true, sortOrder: true },
    });
    const byId = new Map(categories.map((category) => [category.id, category]));
    const ranked = sums
      .flatMap((row) => {
        const category = byId.get(row.categoryId);
        return category ? [{ category, amount: row._sum.amount ?? ZERO }] : [];
      })
      .sort(
        (a, b) =>
          b.amount.comparedTo(a.amount) ||
          Number(a.category.isProtected) - Number(b.category.isProtected) ||
          a.category.sortOrder - b.category.sortOrder,
      );
    const rest = ranked.slice(TOP_CATEGORY_COUNT);
    return {
      top: ranked.slice(0, TOP_CATEGORY_COUNT).map(({ category, amount }) => ({
        category: { id: category.id, name: category.name, isProtected: category.isProtected },
        amount: amount.toFixed(2),
      })),
      others:
        rest.length === 0
          ? null
          : {
              amount: rest.reduce((sum, row) => sum.plus(row.amount), ZERO).toFixed(2),
              categoryIds: rest.map((row) => row.category.id),
            },
    };
  }

  /**
   * Widget C: สถานะปัจจุบันเสมอ ไม่ขึ้นกับเดือนที่เลือก (spec v2.38 ข้อ 10 Dashboard)
   * 7 วันข้างหน้า = วันนี้ถึงวันนี้ + 7 / 7 วันที่ผ่านมา = วันนี้ − 6 ถึงวันนี้
   */
  async recurring(userId: string): Promise<RecurringOverview> {
    const today = todayInBangkok();
    const live = liveOccurrences(userId);
    const [overdue, dueSoon, recentAuto] = await Promise.all([
      this.occurrenceGroup({ ...live, status: 'OVERDUE' }, 'asc'),
      this.occurrenceGroup(
        {
          ...live,
          status: 'UPCOMING',
          dueDate: { gte: toDbDate(today), lte: toDbDate(addDays(today, 7)) },
        },
        'asc',
      ),
      this.occurrenceGroup(
        {
          ...live,
          status: 'PAID',
          recurringItem: { userId, deletedAt: null, mode: 'AUTO' },
          dueDate: { gte: toDbDate(addDays(today, -6)), lte: toDbDate(today) },
        },
        'desc',
      ),
    ]);
    return { overdue, dueSoon, recentAuto };
  }

  private async occurrenceGroup(
    where: Prisma.RecurringOccurrenceWhereInput,
    order: Prisma.SortOrder,
  ): Promise<{ items: OccurrenceRow[]; total: number }> {
    const [rows, total] = await Promise.all([
      this.prisma.recurringOccurrence.findMany({
        where,
        include: {
          recurringItem: { select: { name: true, amount: true, mode: true } },
          transaction: { select: { amount: true } },
        },
        orderBy: [{ dueDate: order }, { id: order }],
        take: WIDGET_ROW_LIMIT,
      }),
      this.prisma.recurringOccurrence.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        recurringItemId: row.recurringItemId,
        name: row.recurringItem.name,
        // รอบที่ลงบัญชีแล้วใช้ยอดที่ลงจริง แก้แม่แบบทีหลังไม่กระทบ (spec F2)
        amount: (row.transaction?.amount ?? row.recurringItem.amount).toFixed(2),
        dueDate: fromDbDate(row.dueDate),
        mode: row.recurringItem.mode,
        status: row.status,
      })),
      total,
    };
  }

  /** Widget D: สลิปที่ยังไม่ยืนยัน ใหม่ไปเก่า */
  async pendingReceipts(userId: string): Promise<PendingReceipts> {
    const where = { userId, deletedAt: null, ...PENDING_RECEIPT };
    const [rows, total] = await Promise.all([
      this.prisma.receipt.findMany({
        where,
        select: { id: true, status: true, aiAmount: true, aiMerchant: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: WIDGET_ROW_LIMIT,
      }),
      this.prisma.receipt.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        status: row.status as 'EXTRACTED' | 'FAILED',
        aiAmount: row.aiAmount?.toFixed(2) ?? null,
        aiMerchant: row.aiMerchant,
        createdAt: row.createdAt.toISOString(),
      })),
      total,
    };
  }

  /** badge บน Home: รายการประจำ = OVERDUE / สลิป = FAILED + EXTRACTED (spec ข้อ 10 Home) */
  async badges(userId: string): Promise<HomeBadges> {
    const [overdueRecurring, pendingReceipts] = await Promise.all([
      this.prisma.recurringOccurrence.count({
        where: { ...liveOccurrences(userId), status: 'OVERDUE' },
      }),
      this.prisma.receipt.count({ where: { userId, deletedAt: null, ...PENDING_RECEIPT } }),
    ]);
    return { overdueRecurring, pendingReceipts };
  }
}
