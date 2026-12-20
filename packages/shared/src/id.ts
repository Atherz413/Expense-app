import { z } from 'zod';

/**
 * แปลงเป็นตัวเล็กแบบเดียวกับที่ Postgres คืนมา เพราะโค้ดเทียบ id เป็น string
 * ส่วน Postgres ถือว่า UUID ตัวใหญ่กับตัวเล็กเป็นค่าเดียวกัน
 */
export const idSchema = (message: string) => z.uuid(message).toLowerCase();
