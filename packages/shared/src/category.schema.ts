import { z } from 'zod';
import { idSchema, responseIdSchema } from './id.js';
import { shortNameSchema } from './text.js';

export const transactionTypeSchema = z.enum(['INCOME', 'EXPENSE'], 'กรุณาเลือกประเภท');
export type TransactionType = z.infer<typeof transactionTypeSchema>;

export const costTypeSchema = z.enum(['FIXED', 'FLEXIBLE'], 'กรุณาเลือกกลุ่มค่าใช้จ่าย');
export type CostType = z.infer<typeof costTypeSchema>;

/** รายจ่ายต้องมี costType ส่วนรายรับเป็น null เสมอ (spec ข้อ 11 CHECK constraint) */
export const createCategorySchema = z
  .object({
    name: shortNameSchema.meta({ example: 'กาแฟ' }),
    type: transactionTypeSchema,
    costType: costTypeSchema.nullish(),
  })
  .superRefine(({ type, costType }, context) => {
    if (type === 'EXPENSE' && !costType) {
      context.addIssue({
        code: 'custom',
        path: ['costType'],
        message: 'กรุณาเลือกกลุ่มค่าใช้จ่าย',
      });
    }
  })
  .transform(({ name, type, costType }) => ({
    name,
    type,
    costType: type === 'EXPENSE' ? costType : null,
  }));
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

/** แก้ประเภทหลังสร้างไม่ได้ จึงไม่มี type (spec ข้อ 8) */
export const updateCategorySchema = z.object({
  name: shortNameSchema.meta({ example: 'กาแฟ' }),
  /** null = ไม่เปลี่ยน ให้ส่งค่าที่ api คืนมากลับไปได้ตรงๆ (หมวดรายรับเป็น null) */
  costType: costTypeSchema.nullish(),
});
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const deleteCategoryQuerySchema = z.object({
  /** หมวดปลายทางของรายการเดิม ไม่ส่ง = "ไม่ระบุหมวด" */
  moveToId: idSchema('ไม่พบหมวดนี้ กรุณาเลือกใหม่').optional(),
});
export type DeleteCategoryQuery = z.infer<typeof deleteCategoryQuerySchema>;

export const frequentCategoriesQuerySchema = z.object({ type: transactionTypeSchema });
export type FrequentCategoriesQuery = z.infer<typeof frequentCategoriesQuerySchema>;

export const categorySchema = z.object({
  id: responseIdSchema,
  name: z.string().meta({ example: 'มื้อหลัก' }),
  type: transactionTypeSchema,
  costType: costTypeSchema.nullable(),
  /** true เฉพาะ "ไม่ระบุหมวด" */
  isProtected: z.boolean(),
});
export type Category = z.infer<typeof categorySchema>;

/** จำนวนที่จะถูกย้ายถ้าลบหมวดนี้ */
export const categoryUsageSchema = z.object({
  transactionCount: z.int().meta({ example: 12 }),
  recurringItemCount: z.int().meta({ example: 1 }),
});
export type CategoryUsage = z.infer<typeof categoryUsageSchema>;
