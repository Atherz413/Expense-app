import type { Prisma } from '../generated/prisma/client';
import { UNCATEGORIZED_NAME } from './uncategorized';

/** คัดลอกหมวดตั้งต้นที่ยังไม่ถูกลบ + สร้าง "ไม่ระบุหมวด" ประเภทละ 1 (spec ข้อ 8) */
export async function createSignUpCategories(tx: Prisma.TransactionClient, userId: string) {
  const defaults = await tx.defaultCategory.findMany({
    where: { deletedAt: null },
    select: { name: true, type: true, costType: true, sortOrder: true },
  });
  const sortOrder = Math.max(0, ...defaults.map((category) => category.sortOrder)) + 1;
  const uncategorized = { name: UNCATEGORIZED_NAME, isProtected: true, sortOrder };

  await tx.category.createMany({
    data: [
      ...defaults,
      { ...uncategorized, type: 'INCOME' as const, costType: null },
      { ...uncategorized, type: 'EXPENSE' as const, costType: 'FLEXIBLE' as const },
    ].map((category) => ({ ...category, userId })),
  });
}
