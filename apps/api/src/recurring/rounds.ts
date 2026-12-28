import { addDays, dueDateOnOrAfter } from '@expense/shared';
import { fromDbDate, toDbDate } from '../common/db-date';
import type {
  Prisma,
  RecurringItem,
  RecurringMode,
  RecurringOccurrence,
} from '../generated/prisma/client';
import { markNotified } from './line-notified';

const live = (item: RecurringItem) => ({ recurringItemId: item.id, deletedAt: null });

/**
 * จัดการรอบที่ถึงกำหนดแล้ว จนรายการเหลือรอบ UPCOMING ที่ยังไม่ถึงกำหนด 1 รอบ (spec ข้อ 10 F2)
 * AUTO ลงบัญชีด้วยวันครบกำหนด / REMIND ที่เลยกำหนดเป็น OVERDUE / รันซ้ำไม่ลงซ้ำ
 *
 * ต้องเรียกหลัง lockUser และ item ต้องอ่านหลัง lock ไม่งั้น cron กับผู้ใช้ที่กดพร้อมกันลงรอบเดียวกัน 2 ครั้งได้
 *
 * skipLine = ผู้ใช้เพิ่งสร้างหรือแก้เอง ไม่ต้องส่ง LINE ว่าลงบัญชีให้แล้ว
 */
export async function settleRounds(
  tx: Prisma.TransactionClient,
  item: RecurringItem,
  today: string,
  { skipLine = false } = {},
): Promise<void> {
  let round =
    (await tx.recurringOccurrence.findFirst({
      where: { ...live(item), status: 'UPCOMING' },
      orderBy: { dueDate: 'asc' },
    })) ?? (await reopenRounds(tx, item, today));

  while (isDue(item.mode, fromDbDate(round.dueDate), today)) {
    if (item.mode === 'AUTO') await book(tx, item, round, skipLine);
    else {
      await tx.recurringOccurrence.update({ where: { id: round.id }, data: { status: 'OVERDUE' } });
    }
    round = await openRoundAfter(tx, item, round.dueDate);
  }
}

/** AUTO ลงบัญชีในวันครบกำหนด ส่วน REMIND ยังจ่ายได้ทั้งวันครบกำหนด */
const isDue = (mode: RecurringMode, dueDate: string, today: string) =>
  mode === 'AUTO' ? dueDate <= today : dueDate < today;

/** รอบแรก หรือรอบใหม่หลังแก้วันครบกำหนด: ใกล้ที่สุดที่ไม่ก่อน date และยังไม่มีรอบในวันนั้น */
async function openRoundOnOrAfter(
  tx: Prisma.TransactionClient,
  item: RecurringItem,
  date: string,
): Promise<RecurringOccurrence> {
  const later = await tx.recurringOccurrence.findMany({
    where: { ...live(item), dueDate: { gte: toDbDate(date) } },
    select: { dueDate: true },
  });
  const taken = new Set(later.map((round) => fromDbDate(round.dueDate)));
  let dueDate = dueDateOnOrAfter(item, date);
  while (taken.has(dueDate)) dueDate = dueDateOnOrAfter(item, addDays(dueDate, 1));
  return tx.recurringOccurrence.create({
    data: { recurringItemId: item.id, dueDate: toDbDate(dueDate) },
  });
}

/**
 * รอบที่ผู้ใช้เพิ่งสร้างหรือเพิ่งย้ายวันเอง ครบกำหนดวันนี้ไม่ต้องเตือน "ครบกำหนดวันนี้" (spec ข้อ 10 F2)
 * ต้องจดไว้ เพราะอาจทำก่อน 09:00 หรือ api เริ่มใหม่แล้วตามส่งตอนบ่าย
 */
export async function openRoundByUser(
  tx: Prisma.TransactionClient,
  item: RecurringItem,
  today: string,
): Promise<void> {
  const round = await openRoundOnOrAfter(tx, item, today);
  if (item.mode === 'REMIND' && fromDbDate(round.dueDate) === today) {
    await markNotified(tx, [{ occurrenceId: round.id, type: 'DUE_TODAY' }]);
  }
}

/**
 * รอบถัดจากรอบที่เพิ่งจบ ไม่ใช่ถัดจากรอบที่วันไกลที่สุด: จ่ายรายปีล่วงหน้าแล้วเปลี่ยนเป็นรายเดือน
 * จะมีรอบที่จบแล้วอยู่ไกลกว่ารอบที่รออยู่
 */
export const openRoundAfter = (tx: Prisma.TransactionClient, item: RecurringItem, dueDate: Date) =>
  openRoundOnOrAfter(tx, item, addDays(fromDbDate(dueDate), 1));

/** ปกติมีรอบ UPCOMING เสมอ ถ้าไม่มี (ข้อมูลผิดปกติ) ต่อจากรอบล่าสุดที่ยังไม่ลบ ไม่ปล่อยให้รายการเงียบไป */
async function reopenRounds(tx: Prisma.TransactionClient, item: RecurringItem, today: string) {
  const last = await tx.recurringOccurrence.findFirst({
    where: live(item),
    orderBy: { dueDate: 'desc' },
  });
  return last ? openRoundAfter(tx, item, last.dueDate) : openRoundOnOrAfter(tx, item, today);
}

async function book(
  tx: Prisma.TransactionClient,
  item: RecurringItem,
  round: RecurringOccurrence,
  skipLine: boolean,
) {
  const { id: transactionId } = await tx.transaction.create({
    data: {
      ...recurringTransaction(item),
      amount: item.amount,
      date: round.dueDate,
      paymentChannelId: item.paymentChannelId,
    },
  });
  await tx.recurringOccurrence.update({
    where: { id: round.id },
    data: { status: 'PAID', transactionId },
  });
  if (skipLine) await markNotified(tx, [{ occurrenceId: round.id, type: 'AUTO_PAID' }]);
}

/** ส่วนที่เหมือนกันของรายการที่มาจากรายการประจำ ทั้งที่ระบบลงให้และที่ผู้ใช้กดจ่าย */
export const recurringTransaction = (item: RecurringItem) => ({
  userId: item.userId,
  type: 'EXPENSE' as const,
  source: 'RECURRING' as const,
  note: item.name,
  categoryId: item.categoryId,
});
