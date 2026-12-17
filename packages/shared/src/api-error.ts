import { z } from 'zod';

/** รูปแบบ error เดียวของทั้งระบบ (spec ข้อ 11) */
export const apiErrorSchema = z.object({
  statusCode: z.int(),
  error: z.string(),
  message: z.string(),
  /** error ของแต่ละช่อง เช่น [{ path: 'email', message: 'อีเมลนี้ถูกใช้แล้ว' }] */
  details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
  timestamp: z.iso.datetime(),
  path: z.string(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
