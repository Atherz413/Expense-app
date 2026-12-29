import { z } from 'zod';
import { calendarDateSchema } from './date.js';
import { newIdSchema, responseIdSchema } from './id.js';
import { moneySchema } from './money.js';
import { transactionSchema } from './transaction.schema.js';

/** 5 MB ตรวจทั้งหน้าเว็บและ api (spec ข้อ 10 F1) */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;

/** ชนิดไฟล์ที่รับ api ดูจาก magic bytes ไม่ใช่ Content-Type ที่ส่งมา */
export const RECEIPT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ReceiptImageType = (typeof RECEIPT_IMAGE_TYPES)[number];

export const receiptStatusSchema = z.enum([
  'UPLOADED',
  'PROCESSING',
  'EXTRACTED',
  'FAILED',
  'CONFIRMED',
]);
export type ReceiptStatus = z.infer<typeof receiptStatusSchema>;

/** รออ่านหรือกำลังอ่านอยู่: ยังยืนยันไม่ได้ และหน้าเว็บต้องถามสถานะต่อ (spec ข้อ 6.1) */
export const isBeingRead = ({ status }: { status: ReceiptStatus }): boolean =>
  status === 'UPLOADED' || status === 'PROCESSING';

/** กด "ลองใหม่" ได้สูงสุดต่อสลิป ไม่นับครั้งแรก (spec ข้อ 6.1) */
export const MAX_SLIP_RETRIES = 3;

/** ช่อง id ใน multipart ของ POST /receipts ส่งซ้ำด้วย id เดิมได้สลิปเดิม (spec ข้อ 11 "กดบันทึกซ้ำ") */
export const uploadReceiptIdSchema = newIdSchema('รหัสสลิปไม่ถูกต้อง').optional();

export const receiptSchema = z.object({
  id: responseIdSchema,
  status: receiptStatusSchema,
  /** ยอดที่ AI อ่านได้ / CONFIRMED ใช้ยอดของรายการที่ผูก / null = ยังไม่มียอด */
  amount: moneySchema.nullable(),
  /** เวลาที่อัปโหลด */
  createdAt: z.iso.datetime().meta({ example: '2026-12-23T05:30:00.000Z' }),
  /** รายการที่ยืนยันจากสลิปนี้ มีเฉพาะ CONFIRMED */
  transactionId: responseIdSchema.nullable(),
});
export type Receipt = z.infer<typeof receiptSchema>;

/** ค่าที่ AI อ่านได้สำหรับกรอกฟอร์มยืนยัน ช่องที่ไม่มีเป็น null (spec ข้อ 10 F1) */
export const receiptDetailSchema = receiptSchema.extend({
  aiDate: calendarDateSchema.nullable().meta({ example: '2026-12-01' }),
  aiMerchant: z.string().nullable().meta({ example: 'ร้านทดสอบ' }),
  /** null เมื่อหมวดนั้นเลือกในฟอร์มไม่ได้แล้ว */
  aiCategoryId: responseIdSchema.nullable(),
  /** กด "ลองใหม่" ได้อีกกี่ครั้ง */
  retriesLeft: z.int().min(0).max(MAX_SLIP_RETRIES).meta({ example: 3 }),
});
export type ReceiptDetail = z.infer<typeof receiptDetailSchema>;

export const confirmReceiptResultSchema = z.object({
  transaction: transactionSchema,
  /** สลิปที่ยังต้องตรวจ (EXTRACTED + FAILED) ไม่รวมใบนี้ */
  remaining: z.int().min(0).meta({ example: 1 }),
  /** ใบใหม่สุดที่ยังต้องตรวจ */
  nextReceiptId: responseIdSchema.nullable(),
});
export type ConfirmReceiptResult = z.infer<typeof confirmReceiptResultSchema>;

/** presigned URL ใครมีก็เปิดได้จนหมดอายุ ห้ามเก็บหรือ log (spec ข้อ 9) */
export const receiptImageUrlSchema = z.object({
  url: z.url().meta({ example: 'https://example.r2.cloudflarestorage.com/...' }),
  expiresAt: z.iso.datetime().meta({ example: '2026-12-23T05:40:00.000Z' }),
});
export type ReceiptImageUrl = z.infer<typeof receiptImageUrlSchema>;
