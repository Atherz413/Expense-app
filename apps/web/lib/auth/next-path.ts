/** ปุ่มใน LINE เปิดหน้านี้หน้าเดียว ค่าอื่นทิ้งหมด ไม่งั้นลิงก์ login ของเราใช้พาไปเว็บอื่นได้ */
const RETURN_PATH = /^\/recurring\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** หน้าที่กลับไปได้หลัง login หรือ null / รับค่าจาก URL ตรงๆ ได้ (`next` ซ้ำ 2 ค่ามาเป็น array) */
export const toReturnPath = (value: unknown): string | null =>
  typeof value === 'string' && RETURN_PATH.test(value) ? value : null;
