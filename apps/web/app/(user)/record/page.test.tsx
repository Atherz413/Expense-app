import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import RecordPage from './page';

const returnTo = vi.hoisted(() => vi.fn());
vi.mock('@/components/transactions/record-form', () => ({
  RecordForm: (props: { returnTo: string }) => {
    returnTo(props.returnTo);
    return null;
  },
}));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-21T05:00:00Z'), toFake: ['Date'] });
});
afterEach(() => vi.useRealTimers());

// ✕ กลับหน้าที่กดเข้ามา เหมือนหลังบันทึก (session-guide ข้อ 6.4)
test.each([
  ['the dashboard month', { from: 'dashboard', month: '2026-10' }, '/dashboard?month=2026-10'],
  ['history', { from: 'history' }, '/history'],
  ['Home when opened directly', {}, '/home'],
  ['Home when from is unknown', { from: '//evil.example' }, '/home'],
])('close and save both go back to %s', async (_, query, path) => {
  render(await RecordPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) }));
  expect(screen.getByRole('link', { name: 'ปิด' }).getAttribute('href')).toBe(path);
  expect(returnTo).toHaveBeenLastCalledWith(path);
});
