import { z } from 'zod';
import { newIdSchema, responseIdSchema } from './id.js';
import { moneySchema } from './money.js';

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

/**
 * ช่องข้อความใน multipart ของ POST /receipts
 * ส่งซ้ำด้วย id เดิมได้สลิปเดิม (spec ข้อ 11 "กดบันทึกซ้ำ")
 */
export const uploadReceiptInputSchema = z.object({
  id: newIdSchema('รหัสสลิปไม่ถูกต้อง').optional().meta({
    description: 'UUID v7 ที่หน้าเว็บสุ่มตอนเลือกรูป ไม่ส่ง = api สร้างให้และไม่กันซ้ำ',
    // Swagger UI กรอก example ลงช่องให้เอง ทุกครั้งที่ลองจะกลายเป็น id เดิม
    example: undefined,
  }),
});
export type UploadReceiptInput = z.infer<typeof uploadReceiptInputSchema>;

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

/** presigned URL ใครมีก็เปิดได้จนหมดอายุ ห้ามเก็บหรือ log (spec ข้อ 9) */
export const receiptImageUrlSchema = z.object({
  url: z.url().meta({ example: 'https://example.r2.cloudflarestorage.com/...' }),
  expiresAt: z.iso.datetime().meta({ example: '2026-12-23T05:40:00.000Z' }),
});
export type ReceiptImageUrl = z.infer<typeof receiptImageUrlSchema>;
