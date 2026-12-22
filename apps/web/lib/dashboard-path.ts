import { currentMonthInBangkok, monthSchema } from '@expense/shared';
import { DASHBOARD_PATH } from './nav-items';

/** เดือนใน URL แก้มือได้: ใช้ไม่ได้ หรือเป็นเดือนในอนาคต → เดือนปัจจุบัน (spec v2.38) */
export function readMonth(value: string | string[] | undefined): string {
  const current = currentMonthInBangkok();
  const month = monthSchema.safeParse(value).data;
  return month && month <= current ? month : current;
}

/** เดือนปัจจุบันไม่ใส่ใน URL */
export const dashboardHref = (month: string) =>
  month === currentMonthInBangkok() ? DASHBOARD_PATH : `${DASHBOARD_PATH}?month=${month}`;
