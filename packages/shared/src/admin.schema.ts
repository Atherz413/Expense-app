import { z } from 'zod';
import { roleSchema } from './auth.schema.js';
import { costTypeSchema, transactionTypeSchema } from './category.schema.js';
import { responseIdSchema } from './id.js';
import { paginationQuerySchema } from './pagination.schema.js';
import { hasNoNul } from './text.js';

export const userStatusSchema = z.enum(['ACTIVE', 'SUSPENDED'], 'สถานะไม่ถูกต้อง');
export type UserStatus = z.infer<typeof userStatusSchema>;

/** spec ข้อ 10 Admin (v2.46): ค้นชื่อหรืออีเมล + กรองสถานะ + แบ่งหน้า */
export const adminUserQuerySchema = paginationQuerySchema.extend({
  q: z
    .string('คำค้นไม่ถูกต้อง')
    .trim()
    .max(100, 'คำค้นยาวเกิน 100 ตัวอักษร')
    .refine(hasNoNul, 'มีตัวอักษรที่ใช้ไม่ได้')
    .transform((q) => q || undefined)
    .optional()
    .meta({ description: 'ค้นในชื่อหรืออีเมล ไม่สนตัวพิมพ์เล็กใหญ่', example: 'min' }),
  status: userStatusSchema.optional().meta({ description: 'ไม่ส่ง = ทุกสถานะ' }),
});
export type AdminUserQuery = z.infer<typeof adminUserQuerySchema>;

/**
 * ข้อมูลผู้ใช้ที่ ADMIN เห็นได้ (SRS FR-81) — ห้ามเพิ่ม field อื่น
 * ไม่มียอดเงิน รายการ สลิป lineUserId hash หรือ token (spec ข้อ 10 Admin)
 */
export const adminUserSchema = z.object({
  id: responseIdSchema,
  name: z.string().meta({ example: 'มิน' }),
  email: z.string().meta({ example: 'min@example.com' }),
  role: roleSchema,
  status: userStatusSchema,
  createdAt: z.iso.datetime().meta({ example: '2026-12-03T02:15:00.000Z' }),
  /** ผูก LINE แล้วหรือยัง (ไม่ส่ง lineUserId) */
  lineLinked: z.boolean(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

const count = (example: number) => z.int().min(0).meta({ example });

/** ตัวเลขรวมเท่านั้น สูตรอยู่ใน spec ข้อ 10 Admin (v2.46) */
export const adminStatsSchema = z.object({
  /** role USER เท่านั้น */
  users: z.object({ total: count(25), active: count(24), suspended: count(1) }),
  newUsersThisMonth: count(3),
  transactionsThisMonth: count(420),
  /** ทุกเดือน ไม่นับที่ลบแล้ว / reading = UPLOADED + PROCESSING */
  receipts: z.object({
    reading: count(1),
    extracted: count(2),
    failed: count(1),
    confirmed: count(36),
  }),
  /** null = ยังไม่มีสลิปที่อ่านจบเดือนนี้ (แสดง "—") */
  aiSuccessPercent: z.int().min(0).max(100).nullable().meta({ example: 95 }),
  lineLinked: count(8),
});
export type AdminStats = z.infer<typeof adminStatsSchema>;

/** ไม่มี isProtected เพราะ "ไม่ระบุหมวด" ไม่อยู่ในตารางนี้ (spec ข้อ 8) */
export const defaultCategorySchema = z.object({
  id: responseIdSchema,
  name: z.string().meta({ example: 'มื้อหลัก' }),
  type: transactionTypeSchema,
  costType: costTypeSchema.nullable(),
});
export type DefaultCategory = z.infer<typeof defaultCategorySchema>;
