import { expect, test } from 'vitest';
import { amountSchema, formatMoney, formatNetMoney, formatSignedMoney, signOf } from './money.js';

test.each([
  ['65', '65.00'],
  ['1234.5', '1234.50'],
  ['.5', '0.50'],
  ['5.', '5.00'],
  ['065', '65.00'],
  [' 65 ', '65.00'],
  ['0.01', '0.01'],
  ['9999999.99', '9999999.99'],
])('amount %s becomes %s', (input, output) => {
  expect(amountSchema.parse(input)).toBe(output);
});

test.each([
  ['', 'กรุณากรอกจำนวนเงิน'],
  [undefined, 'กรุณากรอกจำนวนเงิน'],
  ['abc', 'กรุณากรอกเป็นตัวเลข'],
  ['.', 'กรุณากรอกเป็นตัวเลข'],
  ['-5', 'กรุณากรอกเป็นตัวเลข'],
  ['1e3', 'กรุณากรอกเป็นตัวเลข'],
  ['0.00', 'จำนวนเงินต้องมากกว่า 0'],
  ['1.005', 'ทศนิยมได้ไม่เกิน 2 ตำแหน่ง'],
  ['10000000', 'จำนวนเงินต้องไม่เกิน 9,999,999.99'],
])('rejects amount %j', (input, message) => {
  expect(amountSchema.safeParse(input).error?.issues.map((issue) => issue.message)).toEqual([
    message,
  ]);
});

test('shows money with a separator and 2 decimals, and a sign that is not only a colour', () => {
  expect(formatMoney('1234.50')).toBe('฿1,234.50');
  expect(formatMoney('9999999.99')).toBe('฿9,999,999.99');
  expect(formatMoney('-1234.50')).toBe('-฿1,234.50');
  expect(formatSignedMoney('EXPENSE', '65.00')).toBe('−฿65.00');
  expect(formatSignedMoney('INCOME', '25000.00')).toBe('+฿25,000.00');
});

test('net amounts always carry a sign except zero', () => {
  expect(formatNetMoney('16550.00')).toBe('+฿16,550.00');
  expect(formatNetMoney('-2300.00')).toBe('−฿2,300.00');
  expect(formatNetMoney('0.00')).toBe('฿0.00');
  expect(formatNetMoney('-0.00')).toBe('฿0.00');
  expect([signOf('1.00'), signOf('-0.01'), signOf('0.00')]).toEqual([
    'positive',
    'negative',
    'zero',
  ]);
});
