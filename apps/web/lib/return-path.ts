import { dashboardHref, readMonth } from './dashboard-path';
import { HISTORY_PATH } from './history-path';
import { HOME_PATH } from './nav-items';

type Param = string | string[] | undefined;

/** หน้าที่มีปุ่มไปหน้าบันทึกรายการ รับเฉพาะชื่อในนี้ ลิงก์จากข้างนอกจึงพาไปเว็บอื่นไม่ได้ */
const RETURN_PATHS = new Map<string, (month: Param) => string>([
  ['history', () => HISTORY_PATH],
  // กลับสรุปภาพรวมเดือนเดิม (spec v2.38)
  ['dashboard', (month) => dashboardHref(readMonth(month))],
]);

/** กด ✕ หรือบันทึกเสร็จแล้วกลับหน้าที่กดเข้ามา เปิดตรงจากลิงก์ → Home (session-guide ข้อ 6.4) */
export const getReturnPath = (from: Param, month?: Param): string =>
  (typeof from === 'string' && RETURN_PATHS.get(from)?.(month)) || HOME_PATH;

/** ลิงก์ปุ่ม ADD บนสรุปภาพรวม */
export const recordFromDashboardHref = (month: string) => `/record?from=dashboard&month=${month}`;
