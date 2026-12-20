import { HISTORY_PATH } from './history-path';

const HOME_PATH = '/home';

/** หน้าที่มีปุ่มไปหน้าบันทึกรายการ รับเฉพาะชื่อในนี้ ลิงก์จากข้างนอกจึงพาไปเว็บอื่นไม่ได้ */
const RETURN_PATHS = new Map([['history', HISTORY_PATH]]);

/** บันทึกเสร็จแล้วกลับหน้าที่กดเข้ามา เปิดตรงจากลิงก์ → Home (session-guide ข้อ 6.4) */
export const getReturnPath = (from: string | string[] | undefined): string =>
  (typeof from === 'string' && RETURN_PATHS.get(from)) || HOME_PATH;
