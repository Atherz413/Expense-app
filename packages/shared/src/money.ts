import { z } from 'zod';
import type { TransactionType } from './category.schema.js';

/** ตรงกับ CHECK ใน DB: 0.01 – 9,999,999.99 (spec ข้อ 5) */
const MAX_INTEGER_DIGITS = 7;

/**
 * ยอดเงินเป็น string ตลอดทาง เช่น "65" → "65.00" ไม่แปลงเป็น number เพื่อไม่ให้ float ทำเลขเพี้ยน
 */
export const amountSchema = z
  .string('กรุณากรอกจำนวนเงิน')
  .trim()
  .transform((value, context) => {
    const [, integer = '', decimals = ''] = /^(\d*)(?:\.(\d*))?$/.exec(value) ?? [];
    const digits = integer.replace(/^0+(?=\d)/, '') || '0';

    let problem: string | null = null;
    if (value === '') problem = 'กรุณากรอกจำนวนเงิน';
    else if (integer + decimals === '') problem = 'กรุณากรอกเป็นตัวเลข';
    else if (decimals.length > 2) problem = 'ทศนิยมได้ไม่เกิน 2 ตำแหน่ง';
    else if (digits.length > MAX_INTEGER_DIGITS) problem = 'จำนวนเงินต้องไม่เกิน 9,999,999.99';
    else if (/^0*$/.test(digits + decimals)) problem = 'จำนวนเงินต้องมากกว่า 0';

    if (problem) {
      context.addIssue({ code: 'custom', message: problem });
      return z.NEVER;
    }
    return `${digits}.${decimals.padEnd(2, '0')}`;
  })
  .meta({ example: '65.00', description: 'บาท ทศนิยมไม่เกิน 2 ตำแหน่ง 0.01 – 9,999,999.99' });

/** ยอดเงินใน response: string ทศนิยม 2 ตำแหน่งเสมอ (spec ข้อ 11) */
export const moneySchema = z.string().meta({ example: '65.00' });

/** ใส่ลูกน้ำคั่นหลักพัน "1234.50" → "1,234.50" */
export function groupThousands(amount: string): string {
  const [integer = '', decimals] = amount.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+$)/g, ',');
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}

/** "1234.50" → "฿1,234.50" / ติดลบ "-120.00" → "-฿120.00" */
export const formatMoney = (amount: string) =>
  amount.startsWith('-') ? `-฿${groupThousands(amount.slice(1))}` : `฿${groupThousands(amount)}`;

/** มีเครื่องหมายเสมอ ไม่ใช้สีอย่างเดียวบอกความหมาย (design-system ข้อ 1.4) */
export const formatSignedMoney = (type: TransactionType, amount: string) =>
  `${type === 'INCOME' ? '+' : '−'}${formatMoney(amount)}`;

/**
 * สุทธิ / คงเหลือ มีเครื่องหมายเสมอ ยกเว้น 0 (design-system ข้อ 1.4)
 * "16550.00" → "+฿16,550.00" / "-2300.00" → "−฿2,300.00" / "0.00" → "฿0.00"
 */
export function formatNetMoney(amount: string): string {
  if (/^-?0*\.?0*$/.test(amount)) return formatMoney(amount.replace('-', ''));
  return amount.startsWith('-') ? `−${formatMoney(amount.slice(1))}` : `+${formatMoney(amount)}`;
}

/** บวก / ลบ / ศูนย์ ใช้เลือกสีของยอดสุทธิ */
export const signOf = (amount: string): 'positive' | 'negative' | 'zero' =>
  /^-?0*\.?0*$/.test(amount) ? 'zero' : amount.startsWith('-') ? 'negative' : 'positive';
