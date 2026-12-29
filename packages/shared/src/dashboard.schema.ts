import { z } from 'zod';
import { currentMonthInBangkok, monthSchema } from './date.js';
import { responseIdSchema } from './id.js';
import { moneySchema } from './money.js';
import { occurrenceStatusSchema, recurringModeSchema } from './recurring.schema.js';
import { transactionCategorySchema } from './transaction.schema.js';

/** ไม่ส่งเดือน = เดือนปัจจุบันตามเวลาไทย */
export const monthQuerySchema = z.object({
  month: monthSchema
    .optional()
    .meta({ description: '"YYYY-MM" ไม่ส่ง = เดือนปัจจุบัน (เวลาไทย)', example: undefined })
    .transform((month) => month ?? currentMonthInBangkok()),
});
export type MonthQuery = z.infer<typeof monthQuerySchema>;

/** Widget A และหลอดบน Home ใช้ตัวเลขชุดเดียวกัน (spec ข้อ 10 Home) / balance ติดลบได้ */
export const monthSummarySchema = z.object({
  income: moneySchema,
  expense: moneySchema,
  balance: moneySchema,
  fixedExpense: moneySchema,
  flexibleExpense: moneySchema,
});
export type MonthSummary = z.infer<typeof monthSummarySchema>;

/** จำนวนหมวดที่แสดงแยกใน widget B ที่เหลือรวมเป็น "หมวดอื่น (N หมวด)" */
export const TOP_CATEGORY_COUNT = 5;

/** Widget B: เรียงยอดมากไปน้อย / others = null เมื่อมีไม่เกิน 5 หมวด */
export const categoryBreakdownSchema = z.object({
  top: z.array(z.object({ category: transactionCategorySchema, amount: moneySchema })),
  others: z
    .object({
      amount: moneySchema,
      /** หมวดนอก 5 อันดับที่มียอดในเดือนนั้น ใช้ทำลิงก์ไปหน้าประวัติ */
      categoryIds: z.array(responseIdSchema),
    })
    .nullable(),
});
export type CategoryBreakdown = z.infer<typeof categoryBreakdownSchema>;

const occurrenceRowSchema = z.object({
  id: responseIdSchema,
  recurringItemId: responseIdSchema,
  name: z.string().meta({ example: 'Netflix' }),
  /** ยอดจากแม่แบบ (รอบไม่เก็บยอดเอง) / รอบที่ลงบัญชีแล้วใช้ยอดของรายการที่ลง */
  amount: moneySchema,
  dueDate: z.string().meta({ example: '2026-12-15' }),
  mode: recurringModeSchema,
  status: occurrenceStatusSchema,
});
export type OccurrenceRow = z.infer<typeof occurrenceRowSchema>;

/** แสดงสูงสุดกลุ่มละ 5 รายการ / total = จำนวนทั้งหมดของกลุ่ม ใช้ตัดสินว่าต้องมี "ดูทั้งหมด" */
const occurrenceGroupSchema = z.object({
  items: z.array(occurrenceRowSchema),
  total: z.int().min(0).meta({ example: 1 }),
});

/** Widget C: สถานะปัจจุบันเสมอ ไม่ขึ้นกับเดือนที่เลือก (spec ข้อ 10 Dashboard) */
export const recurringOverviewSchema = z.object({
  overdue: occurrenceGroupSchema,
  dueSoon: occurrenceGroupSchema,
  recentAuto: occurrenceGroupSchema,
});
export type RecurringOverview = z.infer<typeof recurringOverviewSchema>;

export const pendingReceiptStatusSchema = z.enum(['EXTRACTED', 'FAILED']);

/** Widget D: สลิปที่ยังไม่ยืนยัน ใหม่ไปเก่า สูงสุด 5 แถว */
export const pendingReceiptsSchema = z.object({
  items: z.array(
    z.object({
      id: responseIdSchema,
      status: pendingReceiptStatusSchema,
      aiAmount: moneySchema.nullable(),
      aiMerchant: z.string().nullable().meta({ example: 'KBank' }),
      createdAt: z.iso.datetime().meta({ example: '2026-12-21T05:30:00.000Z' }),
    }),
  ),
  total: z.int().min(0).meta({ example: 1 }),
});
export type PendingReceipts = z.infer<typeof pendingReceiptsSchema>;

/** badge บนไอคอน Home (spec ข้อ 10 Home) */
export const homeBadgesSchema = z.object({
  overdueRecurring: z.int().min(0).meta({ example: 1 }),
  pendingReceipts: z.int().min(0).meta({ example: 2 }),
});
export type HomeBadges = z.infer<typeof homeBadgesSchema>;

/** จำนวนแถวต่อกลุ่มใน widget C และ D */
export const WIDGET_ROW_LIMIT = 5;
