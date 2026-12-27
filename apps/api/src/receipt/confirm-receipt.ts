import { ConflictException, NotFoundException } from '@nestjs/common';
import type { ConfirmReceiptResult, Transaction, TransactionInput } from '@expense/shared';
import type { Prisma } from '../generated/prisma/client';
import { lockUser } from '../prisma/lock-user';
import type { PrismaService } from '../prisma/prisma.service';
import { createTransaction } from '../transaction/create-transaction';
import { toTransaction, TRANSACTION_INCLUDE } from '../transaction/transaction-response';
import { NEWEST_RECEIPT_FIRST, pendingReceiptsOf } from './pending-receipt';

/** สลิป 1 ใบได้รายการเดียว: ยืนยันซ้ำได้รายการเดิม ไม่แก้ทับ (spec ข้อ 11 "กดบันทึกซ้ำ") */
export function confirmReceipt(
  prisma: PrismaService,
  userId: string,
  id: string,
  input: TransactionInput,
): Promise<ConfirmReceiptResult> {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const transaction = await confirmOnce(tx, userId, id, input);
    const where = pendingReceiptsOf(userId);
    const remaining = await tx.receipt.count({ where });
    const next = await tx.receipt.findFirst({
      where,
      select: { id: true },
      orderBy: NEWEST_RECEIPT_FIRST,
    });
    return { transaction, remaining, nextReceiptId: next?.id ?? null };
  });
}

async function confirmOnce(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  input: TransactionInput,
): Promise<Transaction> {
  const receipt = await tx.receipt.findFirst({
    where: { id, userId, deletedAt: null },
    select: { status: true, transaction: { include: TRANSACTION_INCLUDE } },
  });
  if (!receipt) throw new NotFoundException('ไม่พบสลิปนี้');
  if (receipt.transaction) return toTransaction(receipt.transaction);
  if (receipt.status === 'UPLOADED' || receipt.status === 'PROCESSING') {
    throw new ConflictException('กำลังอ่านสลิปอยู่ รอสักครู่');
  }
  const transaction = await createTransaction(tx, { userId, input, source: 'RECEIPT' });
  await tx.receipt.update({
    where: { id },
    data: { status: 'CONFIRMED', transactionId: transaction.id },
  });
  return { ...transaction, receiptId: id };
}
