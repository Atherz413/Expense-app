import { z } from 'zod';

/** Postgres เก็บตัวอักษร NUL ไม่ได้ */
export const hasNoNul = (text: string) => !text.includes('\u0000');

/** กฎชื่อเดียวกันของหมวดและช่องทางจ่าย (spec ข้อ 8, 10 F1) */
export const shortNameSchema = z
  .string('กรุณากรอกชื่อ')
  .trim()
  .min(1, 'กรุณากรอกชื่อ')
  .max(30, 'ชื่อยาวเกิน 30 ตัวอักษร')
  .refine(hasNoNul, 'มีตัวอักษรที่ใช้ไม่ได้');
