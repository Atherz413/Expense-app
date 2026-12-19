import type { TransactionType } from '@expense/shared';
import { fieldError } from '../common/field-error';
import type { Prisma } from '../generated/prisma/client';

type CategoryUse = {
  userId: string;
  categoryId: string;
  /** ประเภทของรายการที่จะใช้หมวดนี้ */
  type: TransactionType;
  /** หมวดเดิมของรายการที่กำลังแก้ ถ้าอยู่ใน "ไม่ระบุหมวด" อยู่แล้วจะคงไว้ได้ */
  currentCategoryId?: string;
};

/**
 * หมวดที่รายการอ้างถึงต้องผ่านกฎนี้ ใช้ร่วมกันทั้ง Transaction และ RecurringItem (spec ข้อ 8, 11)
 * ต้องเรียกหลัง lockUser ไม่งั้นหมวดอาจถูกลบหลังตรวจเสร็จ
 */
export async function assertCategoryUsable(
  tx: Prisma.TransactionClient,
  { userId, categoryId, type, currentCategoryId }: CategoryUse,
): Promise<void> {
  const category = await findCategoryOfType(tx, { userId, categoryId, type, path: 'categoryId' });
  if (category.isProtected && category.id !== currentCategoryId) {
    throw categoryNotSelectable('categoryId');
  }
}

/** ไม่มีจริง ถูกลบ และของคนอื่น ต้องได้ข้อความเดียวกัน ไม่ให้รู้ว่า id นั้นเป็นของคนอื่น */
export async function findCategoryOfType(
  tx: Prisma.TransactionClient,
  { userId, categoryId, type, path }: Omit<CategoryUse, 'currentCategoryId'> & { path: string },
) {
  const category = await tx.category.findFirst({
    where: { id: categoryId, userId, deletedAt: null },
  });
  if (!category) throw fieldError(400, path, 'ไม่พบหมวดนี้ กรุณาเลือกใหม่');
  if (category.type !== type) throw fieldError(400, path, 'หมวดไม่ตรงกับประเภทของรายการ');
  return category;
}

export const categoryNotSelectable = (path: string) =>
  fieldError(400, path, 'เลือกหมวดนี้ไม่ได้ กรุณาเลือกหมวดอื่น');
