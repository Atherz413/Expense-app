import { z } from 'zod';

/** การ์ด LINE ในหน้าตั้งค่า (spec ข้อ 10 F2) */
export const lineLinkSchema = z.object({
  isAvailable: z.boolean().meta({ description: 'false = เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า LINE' }),
  isLinked: z.boolean(),
  addFriendUrl: z.url().nullable().meta({ example: 'https://line.me/R/ti/p/%40123abcde' }),
  code: z
    .object({
      value: z.string().meta({ example: '482915' }),
      expiresAt: z.iso.datetime().meta({ example: '2026-12-21T05:40:00.000Z' }),
    })
    .nullable()
    .meta({ description: 'รหัสที่ยังใช้ได้ ไม่มีหรือหมดอายุแล้ว = null' }),
});
export type LineLink = z.infer<typeof lineLinkSchema>;
