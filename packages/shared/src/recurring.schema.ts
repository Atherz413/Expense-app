import { z } from 'zod';
import { EXAMPLE_ID, idSchema, newIdSchema, responseIdSchema } from './id.js';
import { amountSchema, moneySchema } from './money.js';
import { paymentChannelSchema } from './payment-channel.schema.js';
import { nameSchema } from './text.js';
import { transactionCategorySchema, transactionInputSchema } from './transaction.schema.js';

export const recurringCycleSchema = z.enum(['MONTHLY', 'YEARLY'], 'กรุณาเลือกรอบ');
export type RecurringCycle = z.infer<typeof recurringCycleSchema>;

/** AUTO = ระบบลงบัญชีให้เมื่อถึงกำหนด / REMIND = เตือนแล้วผู้ใช้กดจ่ายเอง */
export const recurringModeSchema = z.enum(['AUTO', 'REMIND'], 'กรุณาเลือกโหมด');
export type RecurringMode = z.infer<typeof recurringModeSchema>;

export const occurrenceStatusSchema = z.enum(['UPCOMING', 'PAID', 'OVERDUE', 'SKIPPED']);
export type OccurrenceStatus = z.infer<typeof occurrenceStatusSchema>;

const integerBetween = (min: number, max: number, message: string) =>
  z.int(message).min(min, message).max(max, message);

const inputFields = z.object({
  name: nameSchema(50).meta({ example: 'Netflix' }),
  amount: amountSchema,
  categoryId: idSchema('กรุณาเลือกหมวด').meta({ description: 'id หมวดรายจ่ายจาก GET /categories' }),
  paymentChannelId: transactionInputSchema.shape.paymentChannelId,
  cycle: recurringCycleSchema,
  dueDay: integerBetween(1, 31, 'กรุณาเลือกวันที่').meta({
    description: 'เดือนที่ไม่มีวันนี้ใช้วันสุดท้ายของเดือน',
    example: 15,
  }),
  dueMonth: integerBetween(1, 12, 'กรุณาเลือกเดือน')
    .nullable()
    .meta({ description: 'ต้องมีเมื่อ cycle = YEARLY / MONTHLY ไม่ใช้', example: null }),
  mode: recurringModeSchema,
});
type InputFields = z.infer<typeof inputFields>;

function requireMonthWhenYearly({ cycle, dueMonth }: InputFields, context: z.RefinementCtx) {
  if (cycle === 'YEARLY' && dueMonth === null) {
    context.addIssue({ code: 'custom', path: ['dueMonth'], message: 'กรุณาเลือกเดือน' });
  }
}

/** สลับจากทุกปีกลับเป็นทุกเดือน ฟอร์มอาจยังส่งเดือนเดิมมา */
const dropUnusedMonth = <Input extends InputFields>(input: Input): Input => ({
  ...input,
  dueMonth: input.cycle === 'YEARLY' ? input.dueMonth : null,
});

/** ใช้ตอนแก้ไข ส่งครบทุกช่อง */
export const recurringItemInputSchema = inputFields
  .superRefine(requireMonthWhenYearly)
  .transform(dropUnusedMonth);
export type RecurringItemInput = z.infer<typeof recurringItemInputSchema>;

/** ส่งซ้ำด้วย id เดิมได้รายการเดิม แบบเดียวกับ POST /transactions (spec ข้อ 11 "กดบันทึกซ้ำ") */
export const createRecurringItemInputSchema = inputFields
  .extend({
    id: newIdSchema('รหัสรายการประจำไม่ถูกต้อง')
      .optional()
      .meta({ description: 'UUID v7 ที่หน้าเว็บสุ่มตอนเปิดฟอร์ม ไม่ส่ง = api สร้างให้และไม่กันซ้ำ' }),
  })
  .superRefine(requireMonthWhenYearly)
  .transform(dropUnusedMonth)
  .meta({
    example: {
      name: 'Netflix',
      amount: '419.00',
      categoryId: EXAMPLE_ID,
      paymentChannelId: null,
      cycle: 'MONTHLY',
      dueDay: 15,
      dueMonth: null,
      mode: 'AUTO',
    },
  });
export type CreateRecurringItemInput = z.infer<typeof createRecurringItemInputSchema>;

/** หมวดใช้ของแม่แบบ แก้ตอนจ่ายไม่ได้ (spec ข้อ 10 F2) */
export const payOccurrenceInputSchema = transactionInputSchema.pick({
  amount: true,
  date: true,
  paymentChannelId: true,
});
export type PayOccurrenceInput = z.infer<typeof payOccurrenceInputSchema>;

/** แถวในหน้ารายการประจำ */
export const recurringItemSchema = z.object({
  id: responseIdSchema,
  name: z.string().meta({ example: 'Netflix' }),
  amount: moneySchema,
  cycle: recurringCycleSchema,
  dueDay: z.int().meta({ example: 15 }),
  dueMonth: z.int().nullable().meta({ example: null }),
  mode: recurringModeSchema,
  /** วันของรอบ UPCOMING */
  nextDueDate: z.string().nullable().meta({ example: '2027-01-15' }),
  /** ป้ายที่แสดง เลือกตามลำดับใน spec ข้อ 10 F2 ไม่ใช่สถานะของรอบใดรอบหนึ่งเสมอ */
  status: occurrenceStatusSchema,
});
export type RecurringItem = z.infer<typeof recurringItemSchema>;

const dueDateSchema = z.string().meta({ example: '2026-12-15' });

const templateSchema = recurringItemSchema.omit({ nextDueDate: true, status: true });

export const recurringItemDetailSchema = templateSchema.extend({
  category: transactionCategorySchema,
  paymentChannel: paymentChannelSchema.nullable(),
  /** รอบที่ยังไม่จบ เก่าสุดก่อน */
  openRounds: z.array(
    z.object({
      id: responseIdSchema,
      dueDate: dueDateSchema,
      status: occurrenceStatusSchema.extract(['UPCOMING', 'OVERDUE']),
    }),
  ),
  /** รอบที่จบแล้ว ใหม่ไปเก่า / SKIPPED ไม่มียอดและไม่มีลิงก์ เพราะรายการถูกลบหรือไม่เคยมี */
  history: z.array(
    z.object({
      id: responseIdSchema,
      dueDate: dueDateSchema,
      status: occurrenceStatusSchema.extract(['PAID', 'SKIPPED']),
      amount: moneySchema.nullable(),
      transactionId: responseIdSchema.nullable(),
    }),
  ),
});
export type RecurringItemDetail = z.infer<typeof recurringItemDetailSchema>;
