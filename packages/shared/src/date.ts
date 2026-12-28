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

/** ชั่วโมงตามเวลาไทย 0–23 / ไทยไม่มี daylight saving จึงเป็น +07:00 เสมอ */
export const hourInBangkok = (now: Date = new Date()): number => (now.getUTCHours() + 7) % 24;

/**
 * ช่วงเวลาของวันไทย ใช้กรอง timestamp เช่น นับสลิปของวัน (start รวม, end ไม่รวม)
 * "2026-12-23" → 22 Dec 17:00 UTC ถึง 23 Dec 17:00 UTC / ไทยไม่มี daylight saving จึงเป็น +07:00 เสมอ
 */
export const bangkokDayBounds = (date: string): { start: Date; end: Date } => ({
  start: new Date(`${date}T00:00:00+07:00`),
  end: new Date(`${addDays(date, 1)}T00:00:00+07:00`),
});

/**
 * ช่วงเวลาของเดือนไทย ใช้กรอง timestamp เช่น ผู้ใช้ใหม่เดือนนี้ (start รวม, end ไม่รวม)
 * "2026-12" → 30 Nov 17:00 UTC ถึง 31 Dec 17:00 UTC
 */
export const bangkokMonthBounds = (month: string): { start: Date; end: Date } => ({
  start: bangkokDayBounds(`${month}-01`).start,
  end: bangkokDayBounds(`${addMonths(month, 1)}-01`).start,
});

const EARLIEST_DATE = '1900-01-01';

/** วันตามปฏิทินใน API "YYYY-MM-DD" เทียบก่อนหลังด้วย < > ได้ตรงๆ */
export const calendarDateSchema = z.iso
  .date({ error: 'วันที่ไม่ถูกต้อง', abort: true })
  .refine((date) => date >= EARLIEST_DATE, { error: 'วันที่ไม่ถูกต้อง', abort: true })
  .meta({ example: '2026-12-21' });

export const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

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

/** จำนวนวันจาก from ถึง to เช่น 1 Dec → 31 Dec = 30 (ไม่นับวันแรก) */
export const daysBetween = (from: string, to: string): number =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000;

/** เดือนใน API "YYYY-MM" */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const monthSchema = z
  .string('เดือนไม่ถูกต้อง')
  .regex(MONTH_PATTERN, 'เดือนไม่ถูกต้อง')
  .refine((month) => month >= EARLIEST_DATE.slice(0, 7), 'เดือนไม่ถูกต้อง')
  .meta({ example: '2026-12' });

/** เดือนปัจจุบันตามเวลาไทย "YYYY-MM" (spec ข้อ 11) */
export const currentMonthInBangkok = (now: Date = new Date()): string =>
  todayInBangkok(now).slice(0, 7);

/** วันแรกและวันสุดท้ายของเดือน "2026-02" → { from: "2026-02-01", to: "2026-02-28" } */
export function monthRange(month: string): { from: string; to: string } {
  const from = `${month}-01`;
  return { from, to: addDays(`${addMonths(month, 1)}-01`, -1) };
}

/** "2026-12" + 1 → "2027-01" */
export function addMonths(month: string, months: number): string {
  const [year = 0, index = 1] = month.split('-').map(Number);
  const total = year * 12 + (index - 1) + months;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** "2026-12" → "Dec 2026" (spec ข้อ 11.1) */
export function formatMonth(month: string): string {
  const [year, index] = month.split('-').map(Number);
  return `${MONTHS[(index ?? 1) - 1]} ${year}`;
}
