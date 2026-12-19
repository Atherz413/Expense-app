import type { Prisma } from '../../src/generated/prisma/client';
import type { PrismaService } from '../../src/prisma/prisma.service';

/** เขียนแถวลง DB ตรงๆ สำหรับข้อมูลที่ยังไม่มี endpoint หรือที่ api ไม่ยอมให้สร้าง */
export function createRecords(prisma: PrismaService, userId: string) {
  return {
    transaction: (categoryId: string, data: Partial<Prisma.TransactionUncheckedCreateInput> = {}) =>
      prisma.transaction.create({
        data: {
          userId,
          categoryId,
          type: 'EXPENSE',
          amount: '65.00',
          date: new Date('2026-12-01'),
          ...data,
        },
      }),
    recurringItem: (
      categoryId: string,
      data: Partial<Prisma.RecurringItemUncheckedCreateInput> = {},
    ) =>
      prisma.recurringItem.create({
        data: {
          userId,
          categoryId,
          name: 'Netflix',
          amount: '419.00',
          cycle: 'MONTHLY',
          dueDay: 15,
          mode: 'AUTO',
          ...data,
        },
      }),
    receipt: (data: Partial<Prisma.ReceiptUncheckedCreateInput> = {}) =>
      prisma.receipt.create({
        data: { userId, imageKey: 'receipts/test.jpg', status: 'EXTRACTED', ...data },
      }),
  };
}
