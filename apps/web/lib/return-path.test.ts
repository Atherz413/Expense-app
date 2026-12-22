import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getReturnPath } from './return-path';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-21T05:00:00Z'), toFake: ['Date'] });
});
afterEach(() => vi.useRealTimers());

test('goes back to a known page', () => {
  expect(getReturnPath('history')).toBe('/history');
});

test('goes back to the dashboard month it came from', () => {
  expect(getReturnPath('dashboard', '2026-10')).toBe('/dashboard?month=2026-10');
  expect(getReturnPath('dashboard', '2026-12')).toBe('/dashboard');
  // แก้มือเป็นเดือนในอนาคตหรือค่าแปลก → เดือนปัจจุบัน
  for (const month of ['2027-01', 'abc', undefined]) {
    expect(getReturnPath('dashboard', month)).toBe('/dashboard');
  }
});

test.each([undefined, '', 'https://evil.example', '//evil.example', 'toString', ['history', 'x']])(
  '%j goes to Home',
  (from) => {
    expect(getReturnPath(from)).toBe('/home');
  },
);
