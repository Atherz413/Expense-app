import { z } from 'zod';

export const APP_TIME_ZONE = 'Asia/Bangkok';

const bangkokDateParts = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_TIME_ZONE,
  calendar: 'gregory',
  numberingSystem: 'latn',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * วันที่ปัจจุบันตามเวลาไทย เป็น "YYYY-MM-DD" (spec ข้อ 11)
 * ใช้แทนการอ่านวันที่จาก new Date() ตรงๆ ซึ่งช่วง 00:00–06:59 เวลาไทยจะได้วัน UTC ที่ยังเป็นเมื่อวาน
 */
export function todayInBangkok(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    bangkokDateParts.formatToParts(now).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const EARLIEST_DATE = '1900-01-01';

/** วันตามปฏิทินใน API "YYYY-MM-DD" เทียบก่อนหลังด้วย < > ได้ตรงๆ */
export const calendarDateSchema = z.iso
  .date({ error: 'วันที่ไม่ถูกต้อง', abort: true })
  .refine((date) => date >= EARLIEST_DATE, { error: 'วันที่ไม่ถูกต้อง', abort: true });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-09" → "9 Dec 2026" (spec ข้อ 11.1) */
export function formatDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}

/** คิดเป็น UTC ทั้งขาไปและกลับ วันจึงไม่เลื่อนตามเวลาของเครื่อง */
export function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}
