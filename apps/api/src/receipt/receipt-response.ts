import { MAX_SLIP_RETRIES, type Receipt, type ReceiptDetail } from '@expense/shared';
import { fromDbDate } from '../common/db-date';
import type { Prisma } from '../generated/prisma/client';

/** ไม่ดึง imageKey: ตำแหน่งไฟล์ไม่ออกจาก api */
export const RECEIPT_SELECT = {
  id: true,
  userId: true,
  status: true,
  aiAmount: true,
  createdAt: true,
  deletedAt: true,
  transaction: { select: { id: true, amount: true } },
} satisfies Prisma.ReceiptSelect;

export const RECEIPT_DETAIL_SELECT = {
  ...RECEIPT_SELECT,
  retryCount: true,
  aiDate: true,
  aiMerchant: true,
  aiCategory: { select: { id: true, type: true, isProtected: true, deletedAt: true } },
} satisfies Prisma.ReceiptSelect;

type ReceiptRow = Prisma.ReceiptGetPayload<{ select: typeof RECEIPT_SELECT }>;

export function toReceipt(row: ReceiptRow): Receipt {
  // ผู้ใช้อาจแก้ยอดที่ AI อ่าน สลิปที่ยืนยันแล้วจึงใช้ยอดของรายการ (spec ข้อ 10 F1)
  const transaction = row.status === 'CONFIRMED' ? row.transaction : null;
  return {
    id: row.id,
    status: row.status,
    amount: (transaction?.amount ?? row.aiAmount)?.toFixed(2) ?? null,
    createdAt: row.createdAt.toISOString(),
    transactionId: transaction?.id ?? null,
  };
}

type ReceiptDetailRow = Prisma.ReceiptGetPayload<{ select: typeof RECEIPT_DETAIL_SELECT }>;

export function toReceiptDetail(row: ReceiptDetailRow): ReceiptDetail {
  const category = row.aiCategory;
  // หมวดอาจถูกลบหลัง AI อ่าน ฟอร์มยืนยันเริ่มที่ EXPENSE เสมอ (spec ข้อ 10 F1)
  const usable =
    category && !category.deletedAt && !category.isProtected && category.type === 'EXPENSE';
  return {
    ...toReceipt(row),
    aiDate: row.aiDate && fromDbDate(row.aiDate),
    aiMerchant: row.aiMerchant,
    aiCategoryId: usable ? category.id : null,
    retriesLeft: Math.max(0, MAX_SLIP_RETRIES - row.retryCount),
  };
}
