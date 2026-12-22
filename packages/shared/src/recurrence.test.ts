import { expect, test } from 'vitest';
import { describeCycle, dueDateOnOrAfter, type RecurrenceRule } from './recurrence.js';

const monthly = (dueDay: number): RecurrenceRule => ({ cycle: 'MONTHLY', dueDay, dueMonth: null });
const yearly = (dueMonth: number, dueDay: number): RecurrenceRule => ({
  cycle: 'YEARLY',
  dueDay,
  dueMonth,
});

test.each([
  ['due today counts', monthly(15), '2026-12-15', '2026-12-15'],
  ['later this month', monthly(15), '2026-12-03', '2026-12-15'],
  ['already passed, across the year', monthly(1), '2026-12-03', '2027-01-01'],
  ['31 in February', monthly(31), '2027-02-01', '2027-02-28'],
  ['31 goes back to 31 after February', monthly(31), '2027-03-01', '2027-03-31'],
  ['31 in April', monthly(31), '2027-04-01', '2027-04-30'],
  ['30 in February', monthly(30), '2027-02-10', '2027-02-28'],
  ['29 in a leap year', monthly(29), '2028-02-01', '2028-02-29'],
  ['31 Dec to 31 Jan', monthly(31), '2027-01-01', '2027-01-31'],
  ['yearly, later this year', yearly(12, 15), '2026-03-01', '2026-12-15'],
  ['yearly, already passed', yearly(3, 15), '2026-12-22', '2027-03-15'],
  ['yearly 29 Feb in a normal year', yearly(2, 29), '2026-12-22', '2027-02-28'],
  ['yearly 29 Feb in a leap year', yearly(2, 29), '2027-03-01', '2028-02-29'],
])('%s', (_name, rule, from, expected) => {
  expect(dueDateOnOrAfter(rule, from)).toBe(expected);
});

test('describes the cycle for the screen', () => {
  expect(describeCycle(monthly(15))).toBe('ทุกเดือน วันที่ 15');
  expect(describeCycle(yearly(12, 15))).toBe('ทุกปี 15 Dec');
});
