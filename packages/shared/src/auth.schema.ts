import { z } from 'zod';

/** ใช้ทั้งตอนสมัครและ login เพื่อให้อีเมลที่เก็บและที่ค้นเป็นรูปแบบเดียวกัน (spec ข้อ 11) */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('รูปแบบอีเมลไม่ถูกต้อง').max(254, 'อีเมลยาวเกิน 254 ตัวอักษร'));
