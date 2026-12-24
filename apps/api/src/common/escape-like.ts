/**
 * Prisma ส่ง contains ไปเป็น ILIKE '%คำ%' ตรงๆ ไม่ escape (ทดสอบแล้ว 21 Dec 2026: ค้น "%" ได้ทุกแถว)
 * ใส่ \ หน้า \ % _ ให้เป็นตัวอักษรธรรมดา (\ เป็นตัว escape ตั้งต้นของ LIKE ใน Postgres)
 */
export const escapeLike = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);
