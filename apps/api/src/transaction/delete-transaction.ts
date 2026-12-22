import type { Prisma } from '../generated/prisma/client';

/**
 * ลบสลิปที่ผูกอยู่ด้วย ส่วนรอบของรายการประจำเป็น SKIPPED และเก็บ transactionId ไว้ (spec ข้อ 7)
 * ผู้เรียกต้อง lockUser และตรวจเจ้าของก่อน
 */
export async function deleteTransaction(tx: Prisma.TransactionClient, id: string): Promise<void> {
  const deletedAt = new Date();
  const linked = { transactionId: id, deletedAt: null };
  await tx.receipt.updateMany({ where: linked, data: { deletedAt } });
  await tx.recurringOccurrence.updateMany({ where: linked, data: { status: 'SKIPPED' } });
  await tx.transaction.update({ where: { id }, data: { deletedAt } });
}
