import { NotFoundException } from '@nestjs/common';
import type { Transaction, TransactionInput } from '@expense/shared';
import { assertCategoryUsable } from '../category/category-rules';
import { toDbDate } from '../common/db-date';
import { isUniqueViolation } from '../common/unique-violation';
import type { Prisma } from '../generated/prisma/client';
import { assertChannelUsable } from '../payment-channel/payment-channel-rules';
import { toTransaction, TRANSACTION_INCLUDE } from './transaction-response';

type NewTransaction = {
  userId: string;
  input: TransactionInput;
  source: 'MANUAL' | 'RECEIPT';
  /** ไม่ส่ง = DB สร้างให้ */
  id?: string;
};

/** ทางเดียวที่สร้างรายการจากฟอร์ม ทั้งบันทึกเองและยืนยันสลิป / ผู้เรียกต้อง lockUser ก่อน */
export async function createTransaction(
  tx: Prisma.TransactionClient,
  { userId, input, source, id }: NewTransaction,
): Promise<Transaction> {
  await assertCategoryUsable(tx, { userId, ...input });
  await assertChannelUsable(tx, { userId, ...input });
  const data = { ...toTransactionData(input), id, userId, source };
  try {
    return toTransaction(await tx.transaction.create({ data, include: TRANSACTION_INCLUDE }));
  } catch (error) {
    // ผู้ใช้อื่นใช้ id เดียวกันพร้อมกัน lockUser คนละแถวจึงมาชนกันที่ PK
    if (isUniqueViolation(error, 'Transaction')) throw transactionNotFound();
    throw error;
  }
}

export const toTransactionData = ({
  type,
  amount,
  date,
  categoryId,
  paymentChannelId,
  note,
}: TransactionInput) => ({
  type,
  amount,
  date: toDbDate(date),
  categoryId,
  paymentChannelId,
  note,
});

export const transactionNotFound = () => new NotFoundException('ไม่พบรายการนี้');
