import { amountSchema, calendarDateSchema, hasNoNul } from '@expense/shared';
import type { RawSlip } from '../ai/slip-ai';

const MAX_MERCHANT_LENGTH = 200;
const BUDDHIST_ERA_OFFSET = 543;

/** ค่าที่ผ่านการตรวจแล้ว เก็บลง ai* ของ Receipt ได้ */
export type SlipFields = {
  amount: string;
  date: string;
  merchant: string | null;
  categoryId: string | null;
};

/**
 * ตรวจคำตอบของ AI ซึ่งเชื่อไม่ได้ (spec ข้อ 6.1, 9)
 * ยอดหรือวันที่ไม่ผ่าน → null = FAILED / ร้านหรือหมวดไม่ผ่าน → ช่องนั้นว่าง
 * categoryIds เรียงตามลำดับชื่อหมวดที่ส่งให้ AI ผู้เรียกต้องเช็คหมวดใน DB ซ้ำตอนเขียนผล
 */
export function toSlipFields(
  raw: RawSlip,
  categoryIds: string[],
  today: string,
): SlipFields | null {
  const amount = readAmount(raw.amount);
  const date = readDate(raw, today);
  if (!raw.isSlip || !amount || !date) return null;
  return {
    amount,
    date,
    merchant: readMerchant(raw.merchant),
    categoryId: categoryIds[(raw.categoryNumber ?? 0) - 1] ?? null,
  };
}

/** "฿1,250.00" → "1250.00" */
function readAmount(printed: string | null): string | null {
  const digits = printed?.replace(/[,฿\s]|บาท|THB/gi, '');
  return amountSchema.safeParse(digits).data ?? null;
}

function readDate({ day, month, year }: RawSlip, today: string): string | null {
  if (day === null || month === null || year === null) return null;
  const date = toDate(toChristianYear(year, Number(today.slice(0, 4))), month, day);
  return date && date <= today ? date : null;
}

/**
 * ปี 2 หลักเป็นได้ทั้ง พ.ศ. และ ค.ศ. เลือกปีที่ใกล้ปีนี้สุดก่อนดูวัน: "69" และ "26" → 2026
 * ปีที่เลือกแล้ววันไม่มีจริงหรือเป็นอนาคต = อ่านไม่ได้ ไม่ถอยไปใช้อีกปี ไม่งั้น "28/12/26" กลายเป็น 1983 (spec ข้อ 6.1)
 */
function toChristianYear(printed: number, thisYear: number): number {
  if (printed < 0 || printed > 99) {
    return printed >= 2400 ? printed - BUDDHIST_ERA_OFFSET : printed;
  }
  const buddhist = 2500 - BUDDHIST_ERA_OFFSET + printed;
  const christian = 2000 + printed;
  return Math.abs(buddhist - thisYear) < Math.abs(christian - thisYear) ? buddhist : christian;
}

/** วันที่ไม่มีจริง เช่น 31 ก.พ. → null ไม่เลื่อนเป็นวันถัดไป */
function toDate(year: number, month: number, day: number): string | null {
  const pad = (value: number, length: number) => String(value).padStart(length, '0');
  return (
    calendarDateSchema.safeParse(`${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`).data ?? null
  );
}

function readMerchant(printed: string | null): string | null {
  const merchant = printed?.trim();
  if (!merchant || !hasNoNul(merchant)) return null;
  // ตัดกลาง emoji จะเหลือครึ่งตัวที่เก็บไม่ได้
  return merchant.slice(0, MAX_MERCHANT_LENGTH).replace(/[\uD800-\uDBFF]$/, '');
}
