import type { Receipt } from '@expense/shared';
import { transactionHref } from './history-path';
import { SLIPS_PATH } from './nav-items';

/** dashboardMonth = เปิดจากสรุปภาพรวมของเดือนนั้น บันทึกครบแล้วกลับไปเดือนเดิม */
export const slipHref = (id: string, dashboardMonth?: string) =>
  `${SLIPS_PATH}/${id}${dashboardMonth ? `?from=dashboard&month=${dashboardMonth}` : ''}`;

export const slipListHref = (page: number) =>
  page > 1 ? `${SLIPS_PATH}?page=${page}` : SLIPS_PATH;

/** ยืนยันแล้วไปรายการที่ผูกอยู่ สถานะอื่นไปหน้าของสลิป (session-guide ข้อ 6.4) */
export const slipRowHref = ({ id, status, transactionId }: Receipt) =>
  status === 'CONFIRMED' && transactionId ? transactionHref(transactionId) : slipHref(id);
