/**
 * สถานะหลอดรายจ่ายบน Home (spec ข้อ 10 Home) r = รายจ่ายเดือนนี้ ÷ รายรับเดือนนี้ คิดจากค่าจริงก่อนปัด
 * เทียบเป็นสตางค์ด้วย BigInt ไม่หาร ไม่ใช้ float ขอบเกณฑ์จึงไม่เพี้ยน
 * เช่น 27,500.00 / 25,000.00 = 110% พอดี → "!" ไม่ใช่ "!!"
 */

export type OverMarks = 1 | 2 | 3;

export type SpendingStatus =
  | { kind: 'normal' | 'near'; expense: string; income: string; fillPercent: number }
  | { kind: 'over'; expense: string; income: string; fillPercent: 100; marks: OverMarks }
  | { kind: 'noIncome'; expense: string };

/** "8450.50" → 845050n (api ส่งทศนิยม 2 ตำแหน่งเสมอ) */
export function toSatang(amount: string): bigint {
  const match = /^(-?)(\d+)\.(\d{2})$/.exec(amount);
  if (!match) throw new Error(`ยอดเงินไม่ถูกรูปแบบ: ${amount}`);
  const [, sign, baht, satang] = match;
  const value = BigInt(baht!) * 100n + BigInt(satang!);
  return sign ? -value : value;
}

export function getSpendingStatus(expense: string, income: string): SpendingStatus {
  const e = toSatang(expense);
  const i = toSatang(income);
  if (i <= 0n) return { kind: 'noIncome', expense };

  // ความยาวหลอดใช้แสดงผลเท่านั้น ปัดเป็น 0.01% ก่อนแปลงเป็น number
  const fillPercent = Number((e * 10_000n) / i) / 100;
  // r < 80%  ⇔  e × 100 < i × 80
  if (e * 100n < i * 80n) return { kind: 'normal', expense, income, fillPercent };
  if (e <= i) return { kind: 'near', expense, income, fillPercent };
  // > 100%: ≤ 110% "!" / ≤ 125% "!!" / > 125% "!!!"
  const marks: OverMarks = e * 100n <= i * 110n ? 1 : e * 100n <= i * 125n ? 2 : 3;
  return { kind: 'over', expense, income, fillPercent: 100, marks };
}

/**
 * ตัวเลขบนหลอด: ไม่มี ฿ ไม่มีทศนิยม ปัดเศษปกติ (ครึ่งขึ้น) เช่น "8450.50" → "8,451"
 * ข้อยกเว้นของรูปแบบเงินเฉพาะจุดนี้ (spec ข้อ 11.1)
 */
export function formatBarNumber(amount: string): string {
  const satang = toSatang(amount);
  const sign = satang < 0n ? -1n : 1n;
  const baht = (satang * sign + 50n) / 100n;
  return `${sign < 0n && baht > 0n ? '-' : ''}${baht.toString().replace(/\B(?=(\d{3})+$)/g, ',')}`;
}
