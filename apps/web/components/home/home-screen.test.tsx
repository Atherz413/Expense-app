import type { MonthSummary } from '@expense/shared';
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { SummaryWidget } from '@/components/dashboard/summary-widget';
import { api, renderPage, replyToGet } from '@/test/api';
import { HomeScreen } from './home-screen';

vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const summary = (expense: string, income = '25000.00'): MonthSummary => ({
  income,
  expense,
  balance: '0.00',
  fixedExpense: '0.00',
  flexibleExpense: expense,
});
const replies = (override: Record<string, unknown> = {}) =>
  replyToGet({
    '/dashboard/summary': summary('8450.00'),
    '/dashboard/badges': { overdueRecurring: 0, pendingReceipts: 0 },
    ...override,
  });

beforeEach(() => {
  // 00:30 ของ 1 Dec 2026 เวลาไทย — UTC ยังเป็น 30 Nov
  vi.useFakeTimers({ now: new Date('2026-11-30T17:30:00Z'), toFake: ['Date'] });
  vi.resetAllMocks();
  replies();
});
afterEach(() => vi.useRealTimers());

const show = () => renderPage(<HomeScreen />);
const header = () => screen.getByRole('region', { name: 'สรุปรายจ่ายเดือนนี้' });
const mood = async () =>
  (await within(header()).findByRole('img', { name: /^มาสคอต/ })).getAttribute('data-mood');

describe('header', () => {
  test('today in Thailand and this month from the same numbers as widget A', async () => {
    show();
    expect(within(header()).getByText('1 Dec 2026')).toBeTruthy();
    expect(await within(header()).findByText('8,450 / 25,000')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/dashboard/summary', { params: { month: '2026-12' } });
  });

  test('matches widget A of this month', async () => {
    replies({ '/dashboard/summary': summary('21000.49', '25000.50') });
    renderPage(
      <>
        <HomeScreen />
        <SummaryWidget month="2026-12" />
      </>,
    );
    expect(await within(header()).findByText('21,000 / 25,001')).toBeTruthy();
    const a = await screen.findByRole('region', { name: 'สรุปเดือน' });
    expect(within(a).getByText('−฿21,000.49')).toBeTruthy();
    expect(within(a).getByText('+฿25,000.50')).toBeTruthy();
    // ทั้งสองที่ถามด้วยเดือนเดียวกัน
    const asked = api.get.mock.calls.filter(([path]) => path === '/dashboard/summary');
    expect(new Set(asked.map(([, options]) => JSON.stringify(options))).size).toBe(1);
  });

  test.each([
    ['19999.99', 'happy', null],
    ['20000.00', 'worried', null],
    ['25000.00', 'worried', null],
    ['25000.01', 'shocked', '!'],
    ['27500.00', 'shocked', '!'],
    ['27500.01', 'shocked', '!!'],
    ['31250.00', 'shocked', '!!'],
    ['31250.01', 'shocked', '!!!'],
  ])('spending %s of 25,000 → %s %s', async (expense, expected, marks) => {
    replies({ '/dashboard/summary': summary(expense) });
    show();
    expect(await mood()).toBe(expected);
    expect(screen.queryByTestId('over-marks')?.textContent ?? null).toBe(marks);
  });

  test('no income yet hides the bar', async () => {
    replies({ '/dashboard/summary': summary('8450.00', '0.00') });
    show();
    expect(await within(header()).findByText('ใช้ไป 8,450')).toBeTruthy();
    expect(within(header()).getByText('ยังไม่มีรายรับเดือนนี้')).toBeTruthy();
    expect(await mood()).toBe('dazed');
  });

  test('a failed load stays in the header', async () => {
    replies({ '/dashboard/summary': new Error('network') });
    show();
    expect(await within(header()).findByText('ใช้ไป —')).toBeTruthy();
    expect(await mood()).toBe('error');
    expect(screen.getByRole('link', { name: 'Record' })).toBeTruthy();
  });

  test('the mascot opens settings', () => {
    show();
    expect(screen.getByRole('link', { name: 'ตั้งค่า' }).getAttribute('href')).toBe('/settings');
  });
});

describe('icons', () => {
  test('all 8 work at once, without waiting for the header', () => {
    api.get.mockReturnValue(new Promise(() => undefined));
    show();
    expect(within(header()).getByRole('status', { name: 'กำลังโหลดยอด' })).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'เมนูหลัก' });
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Record', '/record'],
      ['Slips', '/slips'],
      ['Recurring', '/recurring'],
      ['Dashboard', '/dashboard'],
      ['History', '/history'],
      ['Categories', '/categories'],
      ['Channels', '/channels'],
      ['Settings', '/settings'],
    ]);
    expect(screen.getByRole('link', { name: 'ADD บันทึกรายการ' }).getAttribute('href')).toBe(
      '/record',
    );
  });

  test('badges count what needs attention, 99+ at most', async () => {
    replies({ '/dashboard/badges': { overdueRecurring: 3, pendingReceipts: 120 } });
    show();
    expect(await screen.findByRole('link', { name: 'Recurring (3)' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Slips (99+)' })).toBeTruthy();
  });

  test('no badge when nothing needs attention', async () => {
    show();
    await within(header()).findByText('8,450 / 25,000');
    expect(screen.getByRole('link', { name: 'Slips' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Recurring' })).toBeTruthy();
  });
});
