import { formatDate, formatSignedMoney, type Transaction } from '@expense/shared';

/** เช่น "มื้อหลัก · −฿65.00 · 9 Dec 2026" ใช้ใน dialog ยืนยันลบ */
export const describeTransaction = ({ category, type, amount, date }: Transaction) =>
  [category.name, formatSignedMoney(type, amount), formatDate(date)].join(' · ');
