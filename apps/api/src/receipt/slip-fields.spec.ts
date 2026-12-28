import type { RawSlip } from '../ai/slip-ai';
import { toSlipFields } from './slip-fields';

const TODAY = '2026-12-27';
const CATEGORY_IDS = ['id-food', 'id-travel'];
const raw: RawSlip = {
  isSlip: true,
  amount: '1,250.00',
  day: 24,
  month: 12,
  year: 2569,
  merchant: 'ร้านทดสอบ',
  categoryNumber: 2,
};
const fields = (change: Partial<RawSlip>) =>
  toSlipFields({ ...raw, ...change }, CATEGORY_IDS, TODAY);

test('a good answer fills every field', () => {
  expect(fields({})).toEqual({
    amount: '1250.00',
    date: '2026-12-24',
    merchant: 'ร้านทดสอบ',
    categoryId: 'id-travel',
  });
});

test('something that is not a slip is refused even with an amount', () => {
  expect(fields({ isSlip: false })).toBeNull();
});

test.each([
  [24, 12, 2569, '2026-12-24'],
  [24, 12, 2026, '2026-12-24'],
  [24, 12, 69, '2026-12-24'],
  [24, 12, 26, '2026-12-24'],
  [31, 12, 68, '2025-12-31'],
  [31, 12, 25, '2025-12-31'],
  // วันนี้ใช้ได้ พรุ่งนี้ไม่ได้
  [27, 12, 69, '2026-12-27'],
  [28, 12, 2569, null],
  [28, 12, 2026, null],
  // พรุ่งนี้ของปี 2 หลัก: ใกล้สุดคือ 2026 ซึ่งเป็นอนาคต ห้ามถอยไปใช้ 1983
  [28, 12, 26, null],
  [28, 12, 69, null],
  // ใกล้ปีนี้สุดคือ 2027 ซึ่งไม่มี 29 ก.พ. ห้ามถอยไปใช้ 1984
  [29, 2, 27, null],
  [31, 2, 2569, null],
  [29, 2, 2567, '2024-02-29'],
  [29, 2, 67, '2024-02-29'],
  [0, 12, 2569, null],
  [24, 13, 2569, null],
  [1.5, 12, 2569, null],
  [24, 12, 569, null],
  [24, 12, -69, null],
  [24, 12, 20269, null],
  [null, 12, 2569, null],
  [24, null, 2569, null],
  [24, 12, null, null],
])('date %s/%s/%s is %s', (day, month, year, date) => {
  expect(fields({ day, month, year })?.date ?? null).toBe(date);
});

test.each([
  ['1,250.00', '1250.00'],
  ['฿65', '65.00'],
  [' 65.5 ', '65.50'],
  ['1,250.00 บาท', '1250.00'],
  ['THB 80.00', '80.00'],
  ['0.01', '0.01'],
  ['9,999,999.99', '9999999.99'],
  ['0', null],
  ['0.00', null],
  ['-5', null],
  ['10000000', null],
  ['12.345', null],
  ['1e3', null],
  ['abc', null],
  ['', null],
  [null, null],
])('amount %j is %s', (amount, saved) => {
  expect(fields({ amount })?.amount ?? null).toBe(saved);
});

describe('merchant', () => {
  test('is cut to 200 without splitting an emoji', () => {
    expect(fields({ merchant: 'ก'.repeat(250) })?.merchant).toBe('ก'.repeat(200));
    expect(fields({ merchant: `${'a'.repeat(199)}😀b` })?.merchant).toBe('a'.repeat(199));
  });

  test.each([null, '', '   ', 'a\u0000b'])('%j becomes empty and the rest stays', (merchant) => {
    expect(fields({ merchant })).toMatchObject({ merchant: null, amount: '1250.00' });
  });
});

test.each([0, 3, 99, -1, 1.5, null])(
  'category number %s is no category and the rest stays',
  (categoryNumber) => {
    expect(fields({ categoryNumber })).toMatchObject({ categoryId: null, amount: '1250.00' });
  },
);
