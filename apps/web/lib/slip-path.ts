import type { Receipt } from '@expense/shared';
import { transactionHref } from './history-path';
import { SLIPS_PATH } from './nav-items';

export const slipHref = (id: string) => `${SLIPS_PATH}/${id}`;

export const slipListHref = (page: number) =>
  page > 1 ? `${SLIPS_PATH}?page=${page}` : SLIPS_PATH;

/** ยืนยันแล้วไปรายการที่ผูกอยู่ สถานะอื่นไปหน้าของสลิป (session-guide ข้อ 6.4) */
export const slipRowHref = ({ id, status, transactionId }: Receipt) =>
  status === 'CONFIRMED' && transactionId ? transactionHref(transactionId) : slipHref(id);
