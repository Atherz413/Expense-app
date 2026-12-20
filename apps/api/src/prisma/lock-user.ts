import type { Prisma } from '../generated/prisma/client';

/**
 * เรียกเป็นคำสั่งแรกของ transaction ที่เขียนข้อมูลของผู้ใช้ ให้คำสั่งที่มาพร้อมกันของคนเดียวกันทำทีละคำสั่ง
 * เช่น ลบหมวดพร้อมกับบันทึกรายการในหมวดนั้น
 */
export async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId}::uuid FOR UPDATE`;
}
