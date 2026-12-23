import type { Transaction } from '@expense/shared';
import { fromDbDate } from '../common/db-date';
import type { Prisma } from '../generated/prisma/client';

/** ข้อมูลที่ต้อง include มาด้วยทุกครั้งที่จะตอบ Transaction */
export const TRANSACTION_INCLUDE = {
  category: { select: { id: true, name: true, isProtected: true } },
  paymentChannel: { select: { id: true, name: true } },
  recurringOccurrence: { select: { recurringItem: { select: { id: true, deletedAt: true } } } },
  receipt: { select: { id: true, deletedAt: true } },
} satisfies Prisma.TransactionInclude;

type TransactionRow = Prisma.TransactionGetPayload<{ include: typeof TRANSACTION_INCLUDE }>;

export function toTransaction(row: TransactionRow): Transaction {
  const recurringItem = row.recurringOccurrence?.recurringItem;
  return {
    id: row.id,
    type: row.type,
    amount: row.amount.toFixed(2),
    date: fromDbDate(row.date),
    note: row.note,
    source: row.source,
    category: row.category,
    paymentChannel: row.paymentChannel,
    // แม่แบบที่ลบแล้วเปิดดูไม่ได้ จึงไม่มีลิงก์ (spec ข้อ 10 F3)
    recurringItemId: recurringItem && !recurringItem.deletedAt ? recurringItem.id : null,
    receiptId: row.receipt && !row.receipt.deletedAt ? row.receipt.id : null,
  };
}
