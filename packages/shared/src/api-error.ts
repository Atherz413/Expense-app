import { z } from 'zod';

/** รูปแบบ error เดียวของทั้งระบบ (spec ข้อ 11) */
export const apiErrorSchema = z.object({
  statusCode: z.int().min(400).max(599).meta({ example: 400 }),
  error: z.string().meta({ example: 'Bad Request' }),
  message: z.string().meta({ example: 'ข้อมูลไม่ถูกต้อง' }),
  /** error ของแต่ละช่อง เช่น [{ path: 'email', message: 'อีเมลนี้ถูกใช้แล้ว' }] */
  details: z
    .array(z.object({ path: z.string(), message: z.string() }))
    .optional()
    .meta({ example: [{ path: 'amount', message: 'กรุณากรอกจำนวนเงิน' }] }),
  timestamp: z.iso.datetime().meta({ example: '2026-12-21T05:30:00.000Z' }),
  path: z.string().meta({ example: '/transactions' }),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
