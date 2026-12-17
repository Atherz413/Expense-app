import { expect, test } from 'vitest';
import { todayInBangkok } from './date.js';

test.each([
  ['2026-11-30T16:59:59Z', '2026-11-30'], // 23:59 เวลาไทย
  ['2026-11-30T17:30:00Z', '2026-12-01'], // 00:30 เวลาไทย วันที่ UTC ยังเป็นเมื่อวาน
  ['2026-12-31T17:00:00Z', '2027-01-01'], // ข้ามปี
])('%s is %s in Bangkok', (instant, expected) => {
  expect(todayInBangkok(new Date(instant))).toBe(expected);
});
