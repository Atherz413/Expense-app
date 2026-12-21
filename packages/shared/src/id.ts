import { z } from 'zod';

/**
 * แปลงเป็นตัวเล็กแบบเดียวกับที่ Postgres คืนมา เพราะโค้ดเทียบ id เป็น string
 * ส่วน Postgres ถือว่า UUID ตัวใหญ่กับตัวเล็กเป็นค่าเดียวกัน
 */
export const idSchema = (message: string) => z.uuid(message).toLowerCase();

/** id ที่หน้าเว็บสุ่มตอนเปิดฟอร์ม ต้องเป็น v7 แบบเดียวกับที่ DB สร้าง ให้ index เรียงตามเวลา (spec ข้อ 11) */
export const newIdSchema = (message: string) =>
  z.uuid({ version: 'v7', error: message }).toLowerCase();
