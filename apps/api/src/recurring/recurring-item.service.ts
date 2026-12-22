import { Injectable, NotFoundException } from '@nestjs/common';
import {
  addDays,
  type CreateRecurringItemInput,
  DUE_SOON_DAYS,
  type OccurrenceStatus,
  type Paginated,
  type RecurringItem as RecurringItemRow,
  type RecurringItemDetail,
  type RecurringItemInput,
  todayInBangkok,
} from '@expense/shared';
import { assertCategoryUsable } from '../category/category-rules';
import { fromDbDate } from '../common/db-date';
import { fieldError } from '../common/field-error';
import { toPage, toSkipTake } from '../common/pagination';
import { isUniqueViolation } from '../common/unique-violation';
import type { Prisma, RecurringItem } from '../generated/prisma/client';
import { assertChannelUsable } from '../payment-channel/payment-channel-rules';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';
import { openRoundOnOrAfter, settleRounds } from './rounds';

@Injectable()
export class RecurringItemService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    userId: string,
    query: { page: number; limit: number },
  ): Promise<Paginated<RecurringItemRow>> {
    const [rows, total] = await Promise.all([
      this.listRows(userId, toSkipTake(query)),
      this.prisma.recurringItem.count({ where: { userId, deletedAt: null } }),
    ]);
    const today = todayInBangkok();
    const data = rows.map(({ hasOverdue, lastClosedStatus, ...row }) => ({
      ...row,
      status: statusOf({ ...row, hasOverdue, lastClosedStatus }, today),
    }));
    return toPage(data, total, query.limit);
  }

  /** บิลค้างก่อน แล้ววันครบกำหนดถัดไปใกล้ไปไกล (spec ข้อ 10 F2) Prisma เรียงตามวันของรอบไม่ได้จึงเขียน SQL */
  private listRows(userId: string, { skip, take }: { skip: number; take: number }) {
    return this.prisma.$queryRaw<ListRow[]>`
      SELECT item."id", item."name", item."amount"::text AS "amount", item."cycle"::text AS "cycle",
        item."dueDay", item."dueMonth", item."mode"::text AS "mode",
        next."dueDate"::text AS "nextDueDate",
        EXISTS (
          SELECT 1 FROM "RecurringOccurrence" round
          WHERE round."recurringItemId" = item."id" AND round."deletedAt" IS NULL
            AND round."status" = 'OVERDUE'
        ) AS "hasOverdue",
        closed."status"::text AS "lastClosedStatus"
      FROM "RecurringItem" item
      LEFT JOIN LATERAL (
        SELECT round."dueDate" FROM "RecurringOccurrence" round
        WHERE round."recurringItemId" = item."id" AND round."deletedAt" IS NULL
          AND round."status" = 'UPCOMING'
        ORDER BY round."dueDate" LIMIT 1
      ) next ON true
      LEFT JOIN LATERAL (
        SELECT round."status" FROM "RecurringOccurrence" round
        WHERE round."recurringItemId" = item."id" AND round."deletedAt" IS NULL
          AND round."status" IN ('PAID', 'SKIPPED')
        ORDER BY round."dueDate" DESC LIMIT 1
      ) closed ON true
      WHERE item."userId" = ${userId}::uuid AND item."deletedAt" IS NULL
      ORDER BY "hasOverdue" DESC, next."dueDate", item."id"
      LIMIT ${take} OFFSET ${skip}`;
  }

  get(userId: string, id: string): Promise<RecurringItemDetail> {
    return getDetail(this.prisma, userId, id);
  }

  /** id มาจากหน้าเว็บ ส่งซ้ำได้รายการเดิม แบบเดียวกับ POST /transactions (spec ข้อ 11 "กดบันทึกซ้ำ") */
  create(userId: string, input: CreateRecurringItemInput): Promise<RecurringItemDetail> {
    return this.write(userId, async (tx) => {
      const saved = input.id && (await tx.recurringItem.findUnique({ where: { id: input.id } }));
      // ต้องมาก่อนเช็คชื่อซ้ำ ไม่งั้นส่งซ้ำแล้วชนชื่อของตัวเอง
      if (saved) return getDetail(tx, userId, saved.id);
      await assertInputUsable(tx, userId, input);
      const item = await createItem(tx, { ...input, userId });
      const today = todayInBangkok();
      await openRoundOnOrAfter(tx, item, today);
      await settleRounds(tx, item, today, { skipLine: true });
      return getDetail(tx, userId, item.id);
    });
  }

  update(userId: string, id: string, input: RecurringItemInput): Promise<RecurringItemDetail> {
    return this.write(userId, async (tx) => {
      const current = await findOwn(tx, userId, id);
      await assertInputUsable(tx, userId, input, current);
      const today = todayInBangkok();
      // รอบที่ถึงกำหนดไปแล้วต้องใช้ยอดและโหมดเดิม
      await settleRounds(tx, current, today);
      const item = await tx.recurringItem.update({ where: { id }, data: input });
      if (isRescheduled(current, item)) {
        await tx.recurringOccurrence.updateMany({
          where: { recurringItemId: id, status: 'UPCOMING', deletedAt: null },
          data: { deletedAt: new Date() },
        });
        await openRoundOnOrAfter(tx, item, today);
      }
      // เหลือแค่รอบวันนี้ที่ลงบัญชีได้ เพราะรอบเก่ากว่านี้จบไปแล้วข้างบน
      await settleRounds(tx, item, today, { skipLine: true });
      return getDetail(tx, userId, id);
    });
  }

  /** รอบ PAID / SKIPPED และรายการที่ลงบัญชีแล้วยังอยู่ (spec ข้อ 7) */
  delete(userId: string, id: string): Promise<void> {
    return this.write(userId, async (tx) => {
      await findOwn(tx, userId, id);
      const deletedAt = new Date();
      await tx.recurringOccurrence.updateMany({
        where: { recurringItemId: id, status: { in: ['UPCOMING', 'OVERDUE'] }, deletedAt: null },
        data: { deletedAt },
      });
      await tx.recurringItem.update({ where: { id }, data: { deletedAt } });
    });
  }

  private write<Result>(
    userId: string,
    work: (tx: Prisma.TransactionClient) => Promise<Result>,
  ): Promise<Result> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      return work(tx);
    });
  }
}

type ListRow = Omit<RecurringItemRow, 'status'> & {
  hasOverdue: boolean;
  lastClosedStatus: 'PAID' | 'SKIPPED' | null;
};

/** บิลที่ใกล้ครบกำหนดต้องไม่ขึ้น "จ่ายแล้ว" ของรอบก่อน ไม่งั้นผู้ใช้ลืมจ่าย (spec ข้อ 10 F2) */
function statusOf(row: ListRow, today: string): OccurrenceStatus {
  if (row.hasOverdue) return 'OVERDUE';
  // ไม่เช็คขอบล่าง: หลังเที่ยงคืนก่อน cron รัน บิลที่เพิ่งเลยกำหนดยังเป็น UPCOMING
  const isDueSoon = row.nextDueDate !== null && row.nextDueDate <= addDays(today, DUE_SOON_DAYS);
  if (row.mode === 'REMIND' && isDueSoon) return 'UPCOMING';
  return row.lastClosedStatus ?? 'UPCOMING';
}

const isRescheduled = (before: RecurringItem, after: RecurringItem) =>
  before.cycle !== after.cycle ||
  before.dueDay !== after.dueDay ||
  before.dueMonth !== after.dueMonth;

async function findOwn(tx: Prisma.TransactionClient, userId: string, id: string) {
  const item = await tx.recurringItem.findFirst({ where: { id, userId, deletedAt: null } });
  if (!item) throw notFound();
  return item;
}

async function getDetail(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
): Promise<RecurringItemDetail> {
  const item = await tx.recurringItem.findFirst({
    where: { id, userId, deletedAt: null },
    include: {
      category: { select: { id: true, name: true, isProtected: true } },
      paymentChannel: { select: { id: true, name: true } },
      occurrences: {
        where: { deletedAt: null },
        orderBy: { dueDate: 'asc' },
        include: { transaction: { select: { id: true, amount: true } } },
      },
    },
  });
  if (!item) throw notFound();

  const openRounds: RecurringItemDetail['openRounds'] = [];
  const history: RecurringItemDetail['history'] = [];
  for (const { id, status, transaction, ...round } of item.occurrences) {
    const dueDate = fromDbDate(round.dueDate);
    if (status === 'UPCOMING' || status === 'OVERDUE') openRounds.push({ id, dueDate, status });
    else {
      // SKIPPED ยังผูกกับรายการที่ลบแล้ว ห้ามส่งออกไปเป็นลิงก์ (spec ข้อ 10 F3)
      const paid = status === 'PAID' ? transaction : null;
      history.unshift({
        id,
        dueDate,
        status,
        amount: paid?.amount.toFixed(2) ?? null,
        transactionId: paid?.id ?? null,
      });
    }
  }
  return {
    id: item.id,
    name: item.name,
    amount: item.amount.toFixed(2),
    cycle: item.cycle,
    dueDay: item.dueDay,
    dueMonth: item.dueMonth,
    mode: item.mode,
    category: item.category,
    paymentChannel: item.paymentChannel,
    openRounds,
    history,
  };
}

async function assertInputUsable(
  tx: Prisma.TransactionClient,
  userId: string,
  input: RecurringItemInput,
  current?: RecurringItem,
) {
  await assertNameFree(tx, { userId, name: input.name, exceptId: current?.id });
  await assertCategoryUsable(tx, {
    userId,
    type: 'EXPENSE',
    categoryId: input.categoryId,
    currentCategoryId: current?.categoryId,
  });
  await assertChannelUsable(tx, { userId, paymentChannelId: input.paymentChannelId });
}

type NameCheck = { userId: string; name: string; exceptId?: string };

/** เทียบด้วย lower() แบบเดียวกับ index (เหตุผลเดียวกับชื่อหมวด) */
async function assertNameFree(tx: Prisma.TransactionClient, { userId, name, exceptId }: NameCheck) {
  const taken = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "RecurringItem"
    WHERE "userId" = ${userId}::uuid AND lower("name") = lower(${name}) AND "deletedAt" IS NULL`;
  if (taken.some(({ id }) => id !== exceptId)) {
    throw fieldError(409, 'name', 'มีรายการประจำชื่อนี้แล้ว');
  }
}

/** ชื่อเช็คหลัง lock แล้ว ที่ยังชนได้จึงมีแค่ id ที่คนอื่นเพิ่งใช้พร้อมกัน */
async function createItem(
  tx: Prisma.TransactionClient,
  data: Prisma.RecurringItemUncheckedCreateInput,
) {
  try {
    return await tx.recurringItem.create({ data });
  } catch (error) {
    if (isUniqueViolation(error, 'RecurringItem')) throw notFound();
    throw error;
  }
}

const notFound = () => new NotFoundException('ไม่พบรายการประจำนี้');
