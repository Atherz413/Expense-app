import { z } from 'zod';

/** Postgres เก็บตัวอักษร NUL ไม่ได้ */
export const hasNoNul = (text: string) => !text.includes('\u0000');

export const nameSchema = (maxLength: number) =>
  z
    .string('กรุณากรอกชื่อ')
    .trim()
    .min(1, 'กรุณากรอกชื่อ')
    .max(maxLength, `ชื่อยาวเกิน ${maxLength} ตัวอักษร`)
    .refine(hasNoNul, 'มีตัวอักษรที่ใช้ไม่ได้');

/** กฎชื่อเดียวกันของหมวดและช่องทางจ่าย (spec ข้อ 8, 10 F1) */
export const shortNameSchema = nameSchema(30);
