import { describe, expect, test } from 'vitest';
import { formatBarNumber, getSpendingStatus } from './spending-status';

const INCOME = '25000.00';
const statusOf = (expense: string) => getSpendingStatus(expense, INCOME);

describe('status by the real amounts before rounding (spec 10 Home)', () => {
  test.each([
    ['0.00', 'normal'],
    ['19999.99', 'normal'], // 79.99996%
    ['20000.00', 'near'], // 80% พอดี
    ['25000.00', 'near'], // 100% พอดี
    ['25000.01', 'over'],
  ])('%s of 25,000 is %s', (expense, kind) => {
    expect(statusOf(expense).kind).toBe(kind);
  });

  test.each([
    ['25000.01', 1],
    ['27500.00', 1], // 110% พอดี
    ['27500.01', 2],
    ['31250.00', 2], // 125% พอดี
    ['31250.01', 3],
    ['999999.00', 3], // สูงสุด 3
  ])('%s of 25,000 shows %i "!"', (expense, marks) => {
    expect(statusOf(expense)).toMatchObject({ kind: 'over', marks, fillPercent: 100 });
  });

  test('the bar length follows the ratio', () => {
    expect(statusOf('8450.00')).toMatchObject({ fillPercent: 33.8 });
    expect(statusOf('21000.00')).toMatchObject({ kind: 'near', fillPercent: 84 });
  });

  test('no income this month hides the bar', () => {
    expect(getSpendingStatus('8450.00', '0.00')).toEqual({ kind: 'noIncome', expense: '8450.00' });
  });

  test('a rounded number that looks like 80% is still judged on the real one', () => {
    // 19,999.60 ปัดแล้วเป็น 20,000 แต่ r จริง < 80%
    expect(formatBarNumber('19999.60')).toBe('20,000');
    expect(statusOf('19999.60').kind).toBe('normal');
  });
});

test.each([
  ['8450.00', '8,450'],
  ['8450.49', '8,450'],
  ['8450.50', '8,451'],
  ['0.00', '0'],
  ['9999999.99', '10,000,000'],
  ['123456789.50', '123,456,790'],
])('%s on the bar is %s', (amount, shown) => {
  expect(formatBarNumber(amount)).toBe(shown);
});
