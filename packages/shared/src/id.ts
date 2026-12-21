import { z } from 'zod';

/** UUID v7 สำหรับตัวอย่างใน Swagger เท่านั้น */
export const EXAMPLE_ID = '019b4a5e-8c3f-7d21-9a4b-2f6e1c0d3a57';

/** id ใน response */
export const responseIdSchema = z.uuid().meta({ example: EXAMPLE_ID });

/**
 * แปลงเป็นตัวเล็กแบบเดียวกับที่ Postgres คืนมา เพราะโค้ดเทียบ id เป็น string
 * ส่วน Postgres ถือว่า UUID ตัวใหญ่กับตัวเล็กเป็นค่าเดียวกัน
 */
export const idSchema = (message: string) =>
  z.uuid(message).toLowerCase().meta({ example: EXAMPLE_ID });

/** id ที่หน้าเว็บสุ่มตอนเปิดฟอร์ม ต้องเป็น v7 แบบเดียวกับที่ DB สร้าง ให้ index เรียงตามเวลา (spec ข้อ 11) */
export const newIdSchema = (message: string) =>
  z.uuid({ version: 'v7', error: message }).toLowerCase().meta({ example: EXAMPLE_ID });
