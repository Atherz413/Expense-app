import { createHash } from 'node:crypto';
import { formatDate, formatMoney } from '@expense/shared';
import type { LineNotificationType } from '../generated/prisma/client';
import type { LineMessage } from './line-client';

export type RoundNews = {
  type: LineNotificationType;
  name: string;
  dueDate: string;
  /** ยอดที่ลงบัญชีจริง ใช้กับ AUTO_PAID เท่านั้น */
  amount: string;
};

/** ข้อความตาม SRS FR-62 ที่ส่งช้ากว่าวันของรอบมีวันกำกับ ไม่งั้นค้าง 2 เดือนอ่านเหมือนกัน */
export function describeRound({ type, name, dueDate, amount }: RoundNews, today: string): string {
  switch (type) {
    case 'AUTO_PAID': {
      const round = dueDate === today ? '' : ` (รอบ ${formatDate(dueDate)})`;
      return `${name} ${formatMoney(amount)} ลงบัญชีให้แล้ว${round} ถ้าไม่ได้ถูกตัดเงิน กด 'ไม่ได้ตัด' ในแอป`;
    }
    case 'DUE_IN_3_DAYS':
      return `${name} ครบกำหนด ${formatDate(dueDate)} (อีก 3 วัน)`;
    case 'DUE_TODAY':
      return `${name} ครบกำหนดวันนี้`;
    case 'OVERDUE':
      return `${name} เลยกำหนดแล้ว (ครบกำหนด ${formatDate(dueDate)})`;
  }
}

/** เปิดในเบราว์เซอร์หลักของเครื่อง ซึ่งมักมี login ค้างอยู่ ไม่ใช่เบราว์เซอร์ใน LINE */
export const recurringItemUrl = (webOrigin: string, recurringItemId: string) =>
  new URL(`/recurring/${recurringItemId}?openExternalBrowser=1`, webOrigin).href;

/**
 * ส่งเนื้อหาเดิมให้คนเดิมได้ key เดิมเสมอ แม้ api ล้มแล้วเริ่มใหม่ LINE จึงรู้ว่าเป็นคำขอซ้ำ
 * เนื้อหาเปลี่ยนต้องได้ key ใหม่ ไม่งั้น LINE ตอบว่ารับแล้วทั้งที่ยังไม่ได้ส่งเนื้อหาใหม่
 */
export function retryKeyOf(to: string, roundIds: string[], messages: LineMessage[]): string {
  const bytes = createHash('sha256')
    .update(JSON.stringify([to, roundIds, messages]))
    .digest()
    .subarray(0, 16);
  // UUID รุ่น 5 (สร้างจาก hash)
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  return bytes.toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}
