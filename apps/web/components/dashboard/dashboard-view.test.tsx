import type {
  CategoryBreakdown,
  MonthSummary,
  PendingReceipts,
  RecurringOverview,
  Transaction,
} from '@expense/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, renderPage, replyToGet, testId } from '@/test/api';
import { DashboardView } from './dashboard-view';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const SUMMARY: MonthSummary = {
  income: '25000.00',
  expense: '8450.00',
  balance: '16550.00',
  fixedExpense: '3200.00',
  flexibleExpense: '5250.00',
};
const named = (number: number, name: string) => ({
  id: testId(number),
  name,
  isProtected: false,
});
const BREAKDOWN: CategoryBreakdown = {
  top: [
    { category: named(1, 'ที่พัก'), amount: '2800.00' },
    { category: named(2, 'มื้อหลัก'), amount: '2150.00' },
  ],
  others: { amount: '700.00', categoryIds: [testId(3), testId(4)] },
};
const emptyGroup = { items: [], total: 0 };
const NO_RECURRING: RecurringOverview = {
  overdue: emptyGroup,
  dueSoon: emptyGroup,
  recentAuto: emptyGroup,
};
const NO_RECEIPTS: PendingReceipts = { items: [], total: 0 };
const TRANSACTION: Transaction = {
  id: testId(10),
  type: 'EXPENSE',
  amount: '65.00',
  date: '2026-12-11',
  note: 'ข้าวมันไก่',
  source: 'MANUAL',
  recurringItemId: null,
  receiptId: null,
  category: named(2, 'มื้อหลัก'),
  paymentChannel: null,
};

const replies = (override: Record<string, unknown> = {}) =>
  replyToGet({
    '/dashboard/summary': SUMMARY,
    '/dashboard/categories': BREAKDOWN,
    '/dashboard/recurring': NO_RECURRING,
    '/dashboard/pending-receipts': NO_RECEIPTS,
    '/transactions': { data: [TRANSACTION], total: 1, totalPages: 1 },
    ...override,
  });

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-21T05:00:00Z'), toFake: ['Date'] });
  vi.resetAllMocks();
  replies();
});
afterEach(() => vi.useRealTimers());

const show = (month = '2026-12') => renderPage(<DashboardView month={month} />);
/** รอจน widget โหลดเสร็จ: ตอนโหลดการ์ดเป็น skeleton คนละ element กับตอนมีข้อมูล */
async function widget(name: string) {
  await waitFor(() => {
    const region = screen.getByRole('region', { name });
    if (region.getAttribute('aria-busy')) throw new Error(`${name} ยังโหลดอยู่`);
  });
  return screen.getByRole('region', { name });
}

describe('each widget on its own (frame "Dashboard — Mixed")', () => {
  test('B failing shows the error only inside B, the rest still works', async () => {
    replies({ '/dashboard/categories': new Error('network') });
    show();
    const b = await widget('รายจ่ายแยกหมวด');
    expect(await within(b).findByText('โหลดข้อมูลไม่สำเร็จ')).toBeTruthy();
    expect(within(b).getByRole('button', { name: 'ลองใหม่' })).toBeTruthy();

    expect(await within(await widget('สรุปเดือน')).findByText('+฿16,550.00')).toBeTruthy();
    expect(
      await within(await widget('รายการประจำ')).findByText('ไม่มีรายการประจำที่ต้องดู'),
    ).toBeTruthy();
    expect(await within(await widget('รายการล่าสุด')).findByText('ข้าวมันไก่')).toBeTruthy();
    // D ไม่มีสลิปค้าง → ซ่อนทั้งการ์ด
    expect(screen.queryByRole('region', { name: 'ต้องจัดการ' })).toBeNull();
    expect(screen.getAllByText('โหลดข้อมูลไม่สำเร็จ')).toHaveLength(1);
  });

  test('every widget asks for its own data', async () => {
    show('2026-10');
    await screen.findByText('ข้าวมันไก่');
    const paths = api.get.mock.calls.map(([path]) => path as string);
    expect(paths.sort()).toEqual([
      '/dashboard/categories',
      '/dashboard/pending-receipts',
      '/dashboard/recurring',
      '/dashboard/summary',
      '/transactions',
    ]);
    expect(api.get).toHaveBeenCalledWith('/dashboard/summary', { params: { month: '2026-10' } });
    expect(api.get).toHaveBeenCalledWith('/transactions', {
      params: { from: '2026-10-01', to: '2026-10-31', page: 1, limit: 5 },
    });
  });

  test('a retry in one widget only reloads that widget', async () => {
    replies({ '/dashboard/summary': new Error('network') });
    show();
    const a = await widget('สรุปเดือน');
    replies();
    api.get.mockClear();
    await userEvent.click(await within(a).findByRole('button', { name: 'ลองใหม่' }));
    expect(await within(a).findByText('+฿16,550.00')).toBeTruthy();
    expect(api.get.mock.calls.map(([path]) => path as string)).toEqual(['/dashboard/summary']);
  });
});

describe('A summary', () => {
  test('balance, income, expense, fixed and flexible with signs', async () => {
    show();
    const a = await widget('สรุปเดือน');
    expect((await within(a).findByText('+฿16,550.00')).className).toContain('text-success-strong');
    expect(within(a).getByText('+฿25,000.00')).toBeTruthy();
    expect(within(a).getByText('−฿8,450.00')).toBeTruthy();
    expect(within(a).getByText('฿3,200.00')).toBeTruthy();
    expect(within(a).getByText('฿5,250.00')).toBeTruthy();
  });

  test('spending more than earned is red', async () => {
    replies({ '/dashboard/summary': { ...SUMMARY, balance: '-2300.00' } });
    show();
    const balance = await within(await widget('สรุปเดือน')).findByText('−฿2,300.00');
    expect(balance.className).toContain('text-danger-strong');
  });
});

describe('B categories', () => {
  test('each row opens history for that category and month, the rest in one row', async () => {
    show('2026-10');
    const b = await widget('รายจ่ายแยกหมวด');
    const href = (name: RegExp) => within(b).getByRole('link', { name }).getAttribute('href');
    expect(await within(b).findByText('฿2,800.00')).toBeTruthy();
    expect(href(/^ที่พัก/)).toBe(
      `/history?from=2026-10-01&to=2026-10-31&type=EXPENSE&categoryIds=${testId(1)}`,
    );
    expect(href(/^หมวดอื่น \(2 หมวด\)/)).toBe(
      `/history?from=2026-10-01&to=2026-10-31&type=EXPENSE&categoryIds=${encodeURIComponent(`${testId(3)},${testId(4)}`)}`,
    );
  });

  test('each bar is its share of the whole month, with the rest included', async () => {
    show();
    const b = await widget('รายจ่ายแยกหมวด');
    const widths = [...b.querySelectorAll<HTMLElement>('.bg-primary')].map(
      (bar) => bar.style.width,
    );
    // รวม 2,800 + 2,150 + 700 = 5,650 → 49.55%, 38.05%, 12.38%
    expect(widths).toEqual(['49.55%', '38.05%', '12.38%']);
  });

  test('a month without spending says so', async () => {
    replies({ '/dashboard/categories': { top: [], others: null } });
    show();
    expect(await within(await widget('รายจ่ายแยกหมวด')).findByText('ยังไม่มีรายจ่ายเดือนนี้')).toBeTruthy();
  });
});

describe('C recurring', () => {
  const row = (number: number, status: 'OVERDUE' | 'UPCOMING' | 'PAID', name = 'ค่าไฟ') => ({
    id: testId(number),
    recurringItemId: testId(90),
    name,
    amount: '599.00',
    dueDate: '2026-12-08',
    mode: status === 'PAID' ? ('AUTO' as const) : ('REMIND' as const),
    status,
  });

  test('three groups with status labels, "see all" only when a group has more than 5', async () => {
    replies({
      '/dashboard/recurring': {
        overdue: { items: [row(1, 'OVERDUE', 'ค่าเน็ต')], total: 1 },
        dueSoon: { items: [row(2, 'UPCOMING')], total: 1 },
        recentAuto: { items: [row(3, 'PAID', 'Netflix')], total: 1 },
      },
    });
    show();
    const c = await widget('รายการประจำ');
    expect((await within(c).findByRole('region', { name: 'เลยกำหนด' })).textContent).toContain(
      'ค่าเน็ต฿599.00 · 8 Dec 2026เลยกำหนด',
    );
    // ครบกำหนดใน 7 วัน: วันที่อย่างเดียว / ระบบลงให้: ยอดอย่างเดียว ไม่มีป้าย (spec v2.39)
    expect(within(c).getByRole('region', { name: 'ครบกำหนดใน 7 วัน' }).textContent).toBe(
      'ครบกำหนดใน 7 วันค่าไฟ8 Dec 2026รอครบกำหนด',
    );
    expect(within(c).getByRole('region', { name: 'ระบบลงให้ล่าสุด' }).textContent).toBe(
      'ระบบลงให้ล่าสุดNetflix฿599.00ไม่ได้ตัด',
    );
    expect(within(c).queryByRole('link', { name: 'ดูทั้งหมด' })).toBeNull();
    expect(within(c).getByRole('link', { name: /ค่าเน็ต/ }).getAttribute('href')).toBe(
      `/recurring/${testId(90)}`,
    );
  });

  test('"not charged" asks first, is not part of the row link, then reloads the totals', async () => {
    replies({
      '/dashboard/recurring': {
        ...NO_RECURRING,
        recentAuto: { items: [row(3, 'PAID', 'Netflix')], total: 1 },
      },
    });
    api.post.mockResolvedValue({ data: '' });
    show();
    const button = await screen.findByRole('button', { name: 'ไม่ได้ตัด' });
    expect(button.closest('a')).toBeNull();
    await userEvent.click(button);
    const dialog = await screen.findByRole('dialog', { name: 'Netflix ไม่ได้ตัดรอบนี้?' });
    expect(dialog.textContent).toContain('ลบรายการ −฿599.00 ที่ระบบลงให้เมื่อ 8 Dec 2026');
    expect(api.post).not.toHaveBeenCalled();
    api.get.mockClear();
    await userEvent.click(within(dialog).getByRole('button', { name: 'ไม่ได้ตัด' }));
    expect(await screen.findByText('ลบรายการที่ลงไว้แล้ว')).toBeTruthy();
    expect(api.post).toHaveBeenCalledExactlyOnceWith(
      `/recurring-occurrences/${testId(3)}/not-charged`,
    );
    const reloaded = api.get.mock.calls.map(([path]) => path as string);
    expect(reloaded).toContain('/dashboard/summary');
    expect(reloaded).toContain('/dashboard/recurring');
  });

  test('more than 5 overdue links to the recurring page', async () => {
    replies({
      '/dashboard/recurring': {
        ...NO_RECURRING,
        overdue: { items: [1, 2, 3, 4, 5].map((n) => row(n, 'OVERDUE')), total: 6 },
      },
    });
    show();
    const c = await widget('รายการประจำ');
    const link = await within(c).findByRole('link', { name: 'ดูทั้งหมด' });
    expect(link.getAttribute('href')).toBe('/recurring');
  });
});

describe('D slips to handle', () => {
  const RECEIPTS: PendingReceipts = {
    items: [
      {
        id: testId(1),
        status: 'EXTRACTED',
        aiAmount: '120.00',
        aiMerchant: 'KBank',
        createdAt: '2026-12-10T17:30:00.000Z', // 11 Dec เวลาไทย
      },
      {
        id: testId(2),
        status: 'FAILED',
        aiAmount: null,
        aiMerchant: null,
        createdAt: '2026-12-10T03:00:00.000Z',
      },
    ],
    total: 2,
  };

  test('lists slips with their status, each row opens its slip', async () => {
    replies({ '/dashboard/pending-receipts': RECEIPTS });
    show();
    const d = await widget('ต้องจัดการ');
    expect(await within(d).findByText('สลิป · KBank')).toBeTruthy();
    expect(within(d).getByText('฿120.00 · 11 Dec 2026')).toBeTruthy();
    expect(within(d).getByText('รอยืนยัน')).toBeTruthy();
    expect(within(d).getByText('อ่านไม่สำเร็จ')).toBeTruthy();
    expect(within(d).getByRole('link', { name: 'ดูทั้งหมด' }).getAttribute('href')).toBe('/slips');
    const row = within(d).getByRole('link', { name: /KBank/ });
    expect(row.getAttribute('href')).toBe(`/slips/${testId(1)}?from=dashboard&month=2026-12`);
  });

  test('still shows when loading fails, not hidden as if nothing were left', async () => {
    replies({ '/dashboard/pending-receipts': new Error('network') });
    show();
    const d = await widget('ต้องจัดการ');
    expect(await within(d).findByText('โหลดข้อมูลไม่สำเร็จ')).toBeTruthy();
  });

  test('is visible with a skeleton while loading', async () => {
    api.get.mockImplementation((path: string) =>
      path === '/dashboard/pending-receipts' ? new Promise(() => undefined) : Promise.resolve({}),
    );
    show();
    const d = await screen.findByRole('region', { name: 'ต้องจัดการ' });
    expect(d.getAttribute('aria-busy')).toBe('true');
    expect(within(d).getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
  });

  test('every widget shows its own skeleton, title included, while loading (frame "Dashboard — Loading")', async () => {
    api.get.mockReturnValue(new Promise(() => undefined));
    show();
    for (const name of ['สรุปเดือน', 'รายจ่ายแยกหมวด', 'รายการประจำ', 'ต้องจัดการ', 'รายการล่าสุด']) {
      const region = await screen.findByRole('region', { name });
      expect(within(region).queryByRole('heading')).toBeNull();
      expect(within(region).getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
    }
  });
});

describe('E recent and the page', () => {
  test('"see all" opens history for the chosen month', async () => {
    show('2026-10');
    const e = await widget('รายการล่าสุด');
    expect(within(e).getByRole('link', { name: 'ดูทั้งหมด' }).getAttribute('href')).toBe(
      '/history?from=2026-10-01&to=2026-10-31',
    );
  });

  test('an empty month says so', async () => {
    replies({ '/transactions': { data: [], total: 0, totalPages: 0 } });
    show();
    expect(await within(await widget('รายการล่าสุด')).findByText('ยังไม่มีรายการเดือนนี้')).toBeTruthy();
  });

  test('the month picker cannot go past this month', () => {
    show();
    expect(screen.getByText('Dec 2026')).toBeTruthy();
    expect(screen.getByRole('link', { name: /^เดือนก่อน/ }).getAttribute('href')).toBe(
      '/dashboard?month=2026-11',
    );
    // › แสดงแต่กดไม่ได้ (spec v2.39)
    expect(screen.queryByRole('link', { name: /^เดือนถัดไป/ })).toBeNull();
    expect(screen.getByRole('button', { name: /^เดือนถัดไป/ })).toHaveProperty('disabled', true);
  });

  test('an earlier month can go forward again', () => {
    show('2026-11');
    expect(screen.getByRole('link', { name: /^เดือนถัดไป/ }).getAttribute('href')).toBe('/dashboard');
  });

  test('ADD records and comes back to the same month', () => {
    show('2026-10');
    expect(screen.getByRole('link', { name: 'ADD บันทึกรายการ' }).getAttribute('href')).toBe(
      '/record?from=dashboard&month=2026-10',
    );
  });
});
