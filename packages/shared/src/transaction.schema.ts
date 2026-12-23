import { z } from 'zod';
import { transactionTypeSchema } from './category.schema.js';
import {
  addDays,
  calendarDateSchema,
  currentMonthInBangkok,
  daysBetween,
  monthRange,
  todayInBangkok,
} from './date.js';
import { EXAMPLE_ID, idSchema, newIdSchema, responseIdSchema } from './id.js';
import { amountSchema, moneySchema } from './money.js';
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
  categoryId: idSchema('กรุณาเลือกหมวด').meta({
    description: 'id หมวดที่ type ตรงกัน เอาจาก GET /categories',
  }),
  paymentChannelId: idSchema('ไม่พบช่องทางนี้ กรุณาเลือกใหม่')
    .nullable()
    .meta({ description: 'id จาก GET /payment-channels หรือ null = ไม่ระบุช่องทาง', example: null }),
  note: z
    .string('หมายเหตุไม่ถูกต้อง')
    .trim()
    .max(200, 'หมายเหตุยาวเกิน 200 ตัวอักษร')
    .refine(hasNoNul, 'มีตัวอักษรที่ใช้ไม่ได้')
    .transform((note) => note || null)
    .nullable()
    .meta({ example: 'ข้าวมันไก่' }),
});
export type TransactionInput = z.infer<typeof transactionInputSchema>;

/**
 * ส่งซ้ำด้วย id เดิมได้รายการเดิม ไม่สร้างใหม่ (spec ข้อ 11 "กดบันทึกซ้ำ")
 * หน้าเว็บส่งเสมอ / ไม่ส่งมา api สร้างเองและไม่กันซ้ำ ให้ลองใน Swagger ได้
 */
export const createTransactionInputSchema = transactionInputSchema
  .extend({
    id: newIdSchema('รหัสรายการไม่ถูกต้อง')
      .optional()
      .meta({ description: 'UUID v7 ที่หน้าเว็บสุ่มตอนเปิดฟอร์ม ไม่ส่ง = api สร้างให้และไม่กันซ้ำ' }),
  })
  // ตัวอย่างทั้งก้อนไม่มี id: ลองใน Swagger แก้แค่ categoryId แล้วได้ 201 ทุกครั้ง
  .meta({
    example: {
      type: 'EXPENSE',
      amount: '65.00',
      date: '2026-12-21',
      categoryId: EXAMPLE_ID,
      paymentChannelId: null,
      note: 'ข้าวมันไก่',
    },
  });
export type CreateTransactionInput = z.infer<typeof createTransactionInputSchema>;

export const transactionCategorySchema = z.object({
  id: responseIdSchema,
  name: z.string().meta({ example: 'มื้อหลัก' }),
  isProtected: z.boolean(),
});
export type TransactionCategory = z.infer<typeof transactionCategorySchema>;

export const transactionSchema = z.object({
  id: responseIdSchema,
  type: transactionTypeSchema,
  /** ทศนิยม 2 ตำแหน่งเสมอ เช่น "65.00" */
  amount: moneySchema,
  /** วันตามปฏิทิน "YYYY-MM-DD" */
  date: z.string().meta({ example: '2026-12-21' }),
  note: z.string().nullable().meta({ example: 'ข้าวมันไก่' }),
  source: transactionSourceSchema,
  category: transactionCategorySchema,
  paymentChannel: paymentChannelSchema.nullable(),
  /** รายการประจำต้นทาง ใช้ทำลิงก์ / null = ไม่ได้มาจากรายการประจำ หรือรายการประจำถูกลบแล้ว */
  recurringItemId: responseIdSchema.nullable(),
  /** สลิปต้นทาง ใช้ทำลิงก์ "ดูสลิป" / null = ไม่ได้มาจากสลิป */
  receiptId: responseIdSchema.nullable(),
});
export type Transaction = z.infer<typeof transactionSchema>;

/** ช่วงกว้างสุด 366 วันรวมวันหัวท้าย (spec ข้อ 10 F3) */
export const MAX_RANGE_DAYS = 366;

/**
 * เพดานจำนวนหมวดในตัวกรอง — ลิงก์ "หมวดอื่น (N หมวด)" ของ Dashboard B ส่งทุกหมวดที่เหลือมา
 * 200 id ยาว ~7,400 ตัวอักษร ยังอยู่ในความยาว URL ที่ Node รับได้ (16 KB) (ผู้ใช้ยืนยัน 21 Dec 2026, spec v2.38)
 */
export const MAX_FILTER_CATEGORIES = 200;

/** ค่าของ channelId ที่แปลว่า "ไม่ระบุช่องทาง" */
export const NO_CHANNEL = 'none';

const categoryIdsSchema = z
  .string('หมวดไม่ถูกต้อง')
  .transform((value) => value.split(',').filter(Boolean))
  .pipe(z.array(idSchema('หมวดไม่ถูกต้อง')))
  // ตัดซ้ำหลังแปลงเป็นตัวเล็ก ตัวใหญ่กับตัวเล็กเป็น id เดียวกัน
  .transform((ids) => [...new Set(ids)])
  .pipe(
    z.array(z.string()).max(MAX_FILTER_CATEGORIES, `เลือกหมวดได้ไม่เกิน ${MAX_FILTER_CATEGORIES} หมวด`),
  );

const channelIdSchema = z.union(
  [z.literal(NO_CHANNEL), idSchema('ช่องทางไม่ถูกต้อง')],
  'ช่องทางไม่ถูกต้อง',
);

/**
 * ไม่ใส่ example ให้ตัวกรอง: Swagger UI กรอก example ลงช่องให้เองตอน Try it out แล้วผลจะว่าง
 * (เช่น from = to = วันเดียว, หมวดที่ไม่มีจริง)
 */
const noExample = (description: string) => ({ description, example: undefined });

/** ตัวกรองของหน้าประวัติ ใช้ทั้งรายการและยอดรวม (spec ข้อ 10 F3) */
const filterFields = {
  from: calendarDateSchema.optional().meta(noExample('"YYYY-MM-DD" วันเริ่มต้น (รวมวันนั้น)')),
  to: calendarDateSchema.optional().meta(noExample('"YYYY-MM-DD" วันสิ้นสุด (รวมวันนั้น)')),
  type: transactionTypeSchema.optional(),
  categoryIds: categoryIdsSchema
    .optional()
    .meta(noExample('id หมวด คั่นด้วยจุลภาค (หลายหมวดพร้อมกัน) เอา id จาก GET /categories')),
  channelId: channelIdSchema
    .optional()
    .meta(noExample('id ช่องทางจาก GET /payment-channels หรือ "none" = ไม่ระบุช่องทาง')),
  q: z
    .string('คำค้นไม่ถูกต้อง')
    .trim()
    .max(100, 'คำค้นยาวเกิน 100 ตัวอักษร')
    .refine(hasNoNul, 'มีตัวอักษรที่ใช้ไม่ได้')
    .transform((q) => q || undefined)
    .optional()
    .meta(noExample('ค้นคำในหมายเหตุ ไม่สนตัวพิมพ์เล็กใหญ่')),
};

type FilterFields = { from?: string; to?: string };

/**
 * ไม่ส่งทั้งคู่ = เดือนปัจจุบัน / ส่งแค่ from → to = วันนี้ / ส่งแค่ to → from = to − 365 วัน
 * แล้วตรวจไม่เกิน 366 วัน (spec v2.38 ข้อ 10 F3)
 */
function resolveRange<Query extends FilterFields>(
  query: Query,
  context: z.RefinementCtx,
): Omit<Query, 'from' | 'to'> & { from: string; to: string } {
  const { from, to } = query;
  const range =
    from === undefined && to === undefined
      ? monthRange(currentMonthInBangkok())
      : {
          from: from ?? addDays(to as string, -(MAX_RANGE_DAYS - 1)),
          to: to ?? todayInBangkok(),
        };
  if (range.from > range.to) {
    context.addIssue({
      code: 'custom',
      path: [to === undefined ? 'from' : 'to'],
      message: to === undefined ? 'วันเริ่มต้นต้องไม่เกินวันนี้' : 'วันสิ้นสุดต้องไม่อยู่ก่อนวันเริ่มต้น',
    });
  } else if (daysBetween(range.from, range.to) > MAX_RANGE_DAYS - 1) {
    context.addIssue({
      code: 'custom',
      path: ['to'],
      message: `ช่วงวันที่กว้างได้ไม่เกิน ${MAX_RANGE_DAYS} วัน`,
    });
  }
  return { ...query, ...range };
}

export const transactionFilterSchema = z.object(filterFields).transform(resolveRange);
export type TransactionFilter = z.infer<typeof transactionFilterSchema>;
/** ค่าที่ส่งไปใน query string (ก่อนแปลง) */
export type TransactionFilterParams = z.input<typeof transactionFilterSchema>;

export const listTransactionsQuerySchema = paginationQuerySchema
  .extend(filterFields)
  .transform(resolveRange);
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuerySchema>;

/** ยอดรวมของทุกรายการที่ตรงตัวกรอง ไม่ใช่แค่หน้าที่แสดง / net ติดลบได้ เช่น "-120.00" */
export const transactionSummarySchema = z.object({
  income: moneySchema,
  expense: moneySchema,
  net: moneySchema,
});
export type TransactionSummary = z.infer<typeof transactionSummarySchema>;
