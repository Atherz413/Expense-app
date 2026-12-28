import { expect, test } from 'vitest';
import {
  addDays,
  addMonths,
  bangkokDayBounds,
  bangkokMonthBounds,
  currentMonthInBangkok,
  daysBetween,
  formatDate,
  formatMonth,
  hourInBangkok,
  monthRange,
  monthSchema,
  todayInBangkok,
} from './date.js';

test.each([
  ['2026-11-30T16:59:59Z', '2026-11-30'], // 23:59 เวลาไทย
  ['2026-11-30T17:30:00Z', '2026-12-01'], // 00:30 เวลาไทย วันที่ UTC ยังเป็นเมื่อวาน
  ['2026-12-31T17:00:00Z', '2027-01-01'], // ข้ามปี
])('%s is %s in Bangkok', (instant, expected) => {
  expect(todayInBangkok(new Date(instant))).toBe(expected);
});

test.each([
  ['2026-12-01T01:59:59Z', 8],
  ['2026-12-01T02:00:00Z', 9],
  ['2026-12-01T13:59:59Z', 20],
  ['2026-12-01T17:00:00Z', 0],
])('%s is hour %s in Bangkok', (instant, expected) => {
  expect(hourInBangkok(new Date(instant))).toBe(expected);
});

test('formats a calendar date without shifting it', () => {
  expect(formatDate('2026-12-09')).toBe('9 Dec 2026');
  expect(formatDate('2026-01-31')).toBe('31 Jan 2026');
});

test('adds days across months and years', () => {
  expect(addDays('2026-12-17', -29)).toBe('2026-11-18');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
});

test('the month in Bangkok changes at midnight Thai time', () => {
  expect(currentMonthInBangkok(new Date('2026-11-30T16:59:59Z'))).toBe('2026-11');
  expect(currentMonthInBangkok(new Date('2026-11-30T17:00:00Z'))).toBe('2026-12');
});

test.each([
  ['2026-12', '2026-12-01', '2026-12-31'],
  ['2026-02', '2026-02-01', '2026-02-28'],
  ['2028-02', '2028-02-01', '2028-02-29'],
])('%s runs from %s to %s', (month, from, to) => {
  expect(monthRange(month)).toEqual({ from, to });
});

test('moves months across years', () => {
  expect(addMonths('2026-12', 1)).toBe('2027-01');
  expect(addMonths('2027-01', -1)).toBe('2026-12');
  expect(addMonths('2026-03', -15)).toBe('2024-12');
});

test('formats and validates a month', () => {
  expect(formatMonth('2026-12')).toBe('Dec 2026');
  expect(monthSchema.safeParse('2026-12').success).toBe(true);
  for (const bad of ['2026-13', '2026-1', '1899-12', 'Dec 2026']) {
    expect(monthSchema.safeParse(bad).success).toBe(false);
  }
});

test('counts days between two dates', () => {
  expect(daysBetween('2026-12-01', '2026-12-31')).toBe(30);
  expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365);
});

test('a Thai day runs from 17:00 UTC to 17:00 UTC', () => {
  const bounds = bangkokDayBounds('2026-12-23');
  expect(bounds.start.toISOString()).toBe('2026-12-22T17:00:00.000Z');
  expect(bounds.end.toISOString()).toBe('2026-12-23T17:00:00.000Z');
  expect(bangkokDayBounds('2026-12-31').end.toISOString()).toBe('2026-12-31T17:00:00.000Z');
});

test('bangkokMonthBounds covers the Thai month', () => {
  const { start, end } = bangkokMonthBounds('2026-12');
  expect(start.toISOString()).toBe('2026-11-30T17:00:00.000Z');
  expect(end.toISOString()).toBe('2026-12-31T17:00:00.000Z');
});
