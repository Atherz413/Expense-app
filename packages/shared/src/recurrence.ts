import { addMonths, MONTHS, monthRange } from './date.js';

/** รอบของรายการประจำ: MONTHLY ไม่มีเดือน / YEARLY มีเดือน (CHECK ใน DB) */
export type RecurrenceRule = {
  cycle: 'MONTHLY' | 'YEARLY';
  dueDay: number;
  dueMonth: number | null;
};

/**
 * วันครบกำหนดแรกที่ไม่ก่อน date (รวมวันนั้น) เดือนที่ไม่มีวันนั้นใช้วันสุดท้ายของเดือน (spec ข้อ 10 F2)
 * คิดจาก dueDay เสมอ ไม่ต่อจากวันของรอบก่อน: วันที่ 31 → 28 Feb → 31 Mar ไม่ใช่ 28 Mar
 */
export function dueDateOnOrAfter(rule: RecurrenceRule, date: string): string {
  const month =
    rule.cycle === 'YEARLY'
      ? `${date.slice(0, 4)}-${twoDigits(rule.dueMonth ?? 1)}`
      : date.slice(0, 7);
  const dueDate = dueDateIn(month, rule.dueDay);
  return dueDate >= date
    ? dueDate
    : dueDateIn(addMonths(month, rule.cycle === 'YEARLY' ? 12 : 1), rule.dueDay);
}

function dueDateIn(month: string, dueDay: number): string {
  const lastDay = monthRange(month).to;
  const dueDate = `${month}-${twoDigits(dueDay)}`;
  return dueDate < lastDay ? dueDate : lastDay;
}

const twoDigits = (value: number) => String(value).padStart(2, '0');

/** "ครบกำหนดใน 7 วัน" = วันนี้ถึงวันนี้ + 7 ใช้ทั้ง widget C และป้ายในหน้ารายการประจำ (spec ข้อ 10) */
export const DUE_SOON_DAYS = 7;

/** "ทุกเดือน วันที่ 15" / "ทุกปี 15 Dec" */
export const describeCycle = ({ cycle, dueDay, dueMonth }: RecurrenceRule): string =>
  cycle === 'YEARLY' ? `ทุกปี ${dueDay} ${MONTHS[(dueMonth ?? 1) - 1]}` : `ทุกเดือน วันที่ ${dueDay}`;
