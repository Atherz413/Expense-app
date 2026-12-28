import type { Prisma } from '../generated/prisma/client';

/** สลิปที่รอผู้ใช้ตรวจ: badge, widget D และใบถัดไปหลังยืนยันต้องนับตรงกัน (spec ข้อ 6.1) */
export const pendingReceiptsOf = (userId: string) =>
  ({
    userId,
    deletedAt: null,
    status: { in: ['EXTRACTED', 'FAILED'] },
  }) satisfies Prisma.ReceiptWhereInput;

export const NEWEST_RECEIPT_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.ReceiptOrderByWithRelationInput[];
