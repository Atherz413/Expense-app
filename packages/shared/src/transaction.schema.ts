import { z } from 'zod';
import { transactionTypeSchema } from './category.schema.js';
import { calendarDateSchema, todayInBangkok } from './date.js';
import { idSchema, newIdSchema } from './id.js';
import { amountSchema } from './money.js';
import { paginationQuerySchema } from './pagination.schema.js';
import { paymentChannelSchema } from './payment-channel.schema.js';
import { hasNoNul } from './text.js';

export const transactionSourceSchema = z.enum(['MANUAL', 'RECEIPT', 'RECURRING', 'LINE', 'IMPORT']);
export type TransactionSource = z.infer<typeof transactionSourceSchema>;

/** ใช้ทั้งบันทึกใหม่และแก้ไข ส่งครบทุกช่อง (SRS FR-30, FR-32) */
export const transactionInputSchema = z.object({
  type: transactionTypeSchema,
  amount: amountSchema,
  date: calendarDateSchema.refine((date) => date <= todayInBangkok(), 'วันที่ต้องไม่เกินวันนี้'),
  categoryId: idSchema('กรุณาเลือกหมวด'),
  paymentChannelId: idSchema('ไม่พบช่องทางนี้ กรุณาเลือกใหม่').nullable(),
  note: z
    .string('หมายเหตุไม่ถูกต้อง')
    .trim()
    .max(200, 'หมายเหตุยาวเกิน 200 ตัวอักษร')
    .refine(hasNoNul, 'มีตัวอักษรที่ใช้ไม่ได้')
    .transform((note) => note || null)
    .nullable(),
});
export type TransactionInput = z.infer<typeof transactionInputSchema>;

/**
 * ส่งซ้ำด้วย id เดิมได้รายการเดิม ไม่สร้างใหม่ (spec ข้อ 11 "กดบันทึกซ้ำ")
 * หน้าเว็บส่งเสมอ / ไม่ส่งมา api สร้างเองและไม่กันซ้ำ ให้ลองใน Swagger ได้
 */
export const createTransactionInputSchema = transactionInputSchema.extend({
  id: newIdSchema('รหัสรายการไม่ถูกต้อง').optional(),
});
export type CreateTransactionInput = z.infer<typeof createTransactionInputSchema>;

export const transactionSchema = z.object({
  id: z.uuid(),
  type: transactionTypeSchema,
  /** ทศนิยม 2 ตำแหน่งเสมอ เช่น "65.00" */
  amount: z.string(),
  /** วันตามปฏิทิน "YYYY-MM-DD" */
  date: z.string(),
  note: z.string().nullable(),
  source: transactionSourceSchema,
  category: z.object({ id: z.uuid(), name: z.string(), isProtected: z.boolean() }),
  paymentChannel: paymentChannelSchema.nullable(),
});
export type Transaction = z.infer<typeof transactionSchema>;

/** ไม่ส่งช่วงวันที่ = ทุกวัน / เพดาน 366 วันมาใน Phase 3 (spec ข้อ 10 F3) */
export const listTransactionsQuerySchema = paginationQuerySchema
  .extend({
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ['to'],
    message: 'วันสิ้นสุดต้องไม่อยู่ก่อนวันเริ่มต้น',
  });
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;
