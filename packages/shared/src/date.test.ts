import { expect, test } from 'vitest';
import { addDays, formatDate, todayInBangkok } from './date.js';

test.each([
  ['2026-11-30T16:59:59Z', '2026-11-30'], // 23:59 เวลาไทย
  ['2026-11-30T17:30:00Z', '2026-12-01'], // 00:30 เวลาไทย วันที่ UTC ยังเป็นเมื่อวาน
  ['2026-12-31T17:00:00Z', '2027-01-01'], // ข้ามปี
])('%s is %s in Bangkok', (instant, expected) => {
  expect(todayInBangkok(new Date(instant))).toBe(expected);
});

test('formats a calendar date without shifting it', () => {
  expect(formatDate('2026-12-09')).toBe('9 Dec 2026');
  expect(formatDate('2026-01-31')).toBe('31 Jan 2026');
});

test('adds days across months and years', () => {
  expect(addDays('2026-12-17', -29)).toBe('2026-11-18');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
});
