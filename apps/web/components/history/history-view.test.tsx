import type { Category, PaymentChannel } from '@expense/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import type { NextRouter } from 'next/router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, renderPage, replyToGet, testId } from '@/test/api';
import { clickOn, createLaggingRouter, tick, typeInto } from '@/test/lagging-router';
import { defaultFilters, type HistoryFilters, historyHref, readFilters } from '@/lib/history-path';
import { DateRangeDialog } from './date-range-dialog';
import { HistoryView } from './history-view';
import { SEARCH_DELAY_MS } from './history-filter-bar';

// useRouter ของ Next คืนตัวเดิมทุก render
const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { push: vi.fn(), replace } };
});
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const category = (number: number, name: string, override: Partial<Category> = {}): Category => ({
  id: testId(number),
  name,
  type: 'EXPENSE',
  costType: 'FLEXIBLE',
  isProtected: false,
  ...override,
});
const SNACK = category(1, 'ขนม');
const MEAL_ID = testId(2);
const MEAL = category(2, 'มื้อหลัก');
const NONE = category(3, 'ไม่ระบุหมวด', { isProtected: true });
const SALARY = category(4, 'เงินเดือน', { type: 'INCOME', costType: null });
const CATEGORIES = [SNACK, MEAL, NONE, SALARY];
const KBANK: PaymentChannel = { id: testId(50), name: 'KBank' };
const EMPTY_PAGE = { data: [], total: 0, totalPages: 0 };
const ONE_ROW = {
  data: [
    {
      id: testId(90),
      type: 'EXPENSE',
      amount: '65.00',
      date: '2026-12-11',
      note: 'ข้าวมันไก่',
      source: 'MANUAL',
      recurringItemId: null,
      receiptId: null,
      category: { id: MEAL_ID, name: 'มื้อหลัก', isProtected: false },
      paymentChannel: { id: testId(50), name: 'KBank' },
    },
  ],
  total: 1,
  totalPages: 1,
};
const SUMMARY = { income: '25000.00', expense: '8450.00', net: '16550.00' };

const replies = (override: Record<string, unknown> = {}) =>
  replyToGet({
    '/categories': CATEGORIES,
    '/payment-channels': [KBANK],
    '/transactions': ONE_ROW,
    '/transactions/summary': SUMMARY,
    ...override,
  });

beforeEach(() => {
  // เดือนปัจจุบันตามเวลาไทย = Dec 2026 (UTC ยังเป็น 30 Nov)
  vi.useFakeTimers({ now: new Date('2026-11-30T17:30:00Z'), toFake: ['Date'] });
  vi.resetAllMocks();
  replies();
});
afterEach(() => vi.useRealTimers());

const show = (filters: Partial<HistoryFilters> = {}) =>
  renderPage(<HistoryView filters={{ ...defaultFilters(), ...filters }} page={1} />);
const lastUrl = () => replace.mock.lastCall?.[0] as string;
const chip = (name: RegExp) => screen.getByRole('button', { name });

describe('filters', () => {
  test('start at this month in Thailand with nothing else and no clear button', () => {
    show();
    expect(chip(/^ช่วงวันที่: 1 Dec 2026 – 31 Dec 2026/)).toBeTruthy();
    expect(chip(/^ประเภท: ทั้งหมด/)).toBeTruthy();
    expect(chip(/^หมวดหมู่: ทั้งหมด/)).toBeTruthy();
    expect(chip(/^ช่องทาง: ทั้งหมด/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'ล้างตัวกรอง' })).toBeNull();
  });

  test('the search waits for typing to stop, then starts again from page 1', async () => {
    show();
    await userEvent.type(screen.getByRole('searchbox', { name: 'ค้นหาในบันทึกช่วยจำ' }), ' กาแฟ ');
    expect(replace).not.toHaveBeenCalled();
    await waitFor(() => expect(replace).toHaveBeenCalledOnce(), { timeout: SEARCH_DELAY_MS * 3 });
    expect(lastUrl()).toBe(
      `/history?from=2026-12-01&to=2026-12-31&q=${encodeURIComponent('กาแฟ')}`,
    );
  });

  test('several categories at once, "ไม่ระบุหมวด" included', async () => {
    show();
    await userEvent.click(chip(/^หมวดหมู่:/));
    const dialog = await screen.findByRole('dialog', { name: 'หมวด' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'ขนม' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'ไม่ระบุหมวด' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'ใช้ตัวกรอง (2)' }));
    expect(lastUrl()).toBe(
      `/history?from=2026-12-01&to=2026-12-31&categoryIds=${encodeURIComponent(`${SNACK.id},${NONE.id}`)}`,
    );
  });

  test('choosing a type drops the categories of the other type', async () => {
    show({ categoryIds: [SNACK.id, SALARY.id] });
    expect(await screen.findByRole('button', { name: /^หมวดหมู่: 2 หมวด/ })).toBeTruthy();
    await userEvent.click(chip(/^ประเภท:/));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'รายรับ' }),
    );
    expect(readFilters(Object.fromEntries(new URL(lastUrl(), 'http://x').searchParams))).toEqual({
      ...defaultFilters(),
      type: 'INCOME',
      categoryIds: [SALARY.id],
    });
  });

  test('a channel or no channel at all', async () => {
    show();
    await userEvent.click(chip(/^ช่องทาง:/));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'ไม่ระบุช่องทาง' }),
    );
    expect(lastUrl()).toContain('channelId=none');
  });

  test('a range wider than 366 days cannot be used', async () => {
    renderPage(
      <DateRangeDialog from="2025-12-30" to="2026-12-31" onClose={vi.fn()} onApply={vi.fn()} />,
    );
    const dialog = await screen.findByRole('dialog', { name: 'ช่วงวันที่' });
    expect(dialog.textContent).toContain('ช่วงวันที่กว้างได้ไม่เกิน 366 วัน');
    expect(within(dialog).getByRole('button', { name: 'ใช้ช่วงนี้' })).toHaveProperty('disabled', true);
  });

  test('366 days is fine', async () => {
    const onApply = vi.fn();
    renderPage(
      <DateRangeDialog from="2025-12-31" to="2026-12-31" onClose={vi.fn()} onApply={onApply} />,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'ใช้ช่วงนี้' }));
    expect(onApply).toHaveBeenCalledWith({ from: '2025-12-31', to: '2026-12-31' });
  });

  test('filters in use show their values on dark chips, without a clear button while rows show', async () => {
    show({ type: 'EXPENSE', categoryIds: [SNACK.id], channelId: KBANK.id, q: 'กาแฟ' });
    const category = await screen.findByRole('button', { name: /^หมวดหมู่: ขนม/ });
    expect(await screen.findByRole('button', { name: /^ช่องทาง: KBank/ })).toBeTruthy();
    expect(chip(/^ประเภท: รายจ่าย/).className).toContain('bg-ink');
    expect(category.className).toContain('bg-ink');
    // ช่วงวันที่เป็นพื้นเข้มเสมอ / ตัวกรองที่ไม่ได้ใช้พื้นขาว
    expect(chip(/^ช่วงวันที่:/).className).toContain('bg-ink');
    await screen.findByText('ข้าวมันไก่ · KBank');
    expect(screen.queryByRole('link', { name: 'ล้างตัวกรอง' })).toBeNull();
  });
});

describe('totals', () => {
  test('of every match with signs and colors, asked with the same filters', async () => {
    show({ type: 'EXPENSE' });
    const card = await screen.findByRole('region', { name: 'ยอดรวมตามตัวกรอง' });
    expect(card.textContent).toBe('รายรับ+฿25,000.00รายจ่าย−฿8,450.00สุทธิ+฿16,550.00');
    expect(api.get).toHaveBeenCalledWith('/transactions/summary', {
      params: { from: '2026-12-01', to: '2026-12-31', type: 'EXPENSE' },
    });
  });

  test('a negative net is red with a minus sign', async () => {
    replies({ '/transactions/summary': { income: '0.00', expense: '120.00', net: '-120.00' } });
    show();
    const net = await screen.findByText('−฿120.00', { selector: '.text-danger-strong' });
    expect(net).toBeTruthy();
  });

  test('failing totals do not hide the list', async () => {
    replies({ '/transactions/summary': new Error('network') });
    show();
    expect(await screen.findByText('โหลดยอดรวมไม่สำเร็จ')).toBeTruthy();
    expect(await screen.findByText('ข้าวมันไก่ · KBank')).toBeTruthy();
  });

  test('no totals card when nothing matches or the list cannot load (Stitch)', async () => {
    replies({ '/transactions': EMPTY_PAGE });
    const { unmount } = show({ q: 'zzz' });
    expect(await screen.findByText('ไม่พบรายการที่ตรงกับตัวกรอง')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'ยอดรวมตามตัวกรอง' })).toBeNull();
    // ปุ่มล้างตัวกรองมีที่เดียว
    expect(screen.getAllByRole('link', { name: 'ล้างตัวกรอง' })).toHaveLength(1);
    unmount();

    replies({ '/transactions': new Error('network') });
    show();
    expect(await screen.findByText('ไม่สามารถดึงรายการได้ กรุณาลองใหม่อีกครั้ง')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'ยอดรวมตามตัวกรอง' })).toBeNull();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  test('zero totals have no sign', async () => {
    replies({ '/transactions/summary': { income: '0.00', expense: '65.00', net: '-65.00' } });
    show();
    const card = await screen.findByRole('region', { name: 'ยอดรวมตามตัวกรอง' });
    expect(card.textContent).toBe('รายรับ฿0.00รายจ่าย−฿65.00สุทธิ−฿65.00');
  });
});

describe('the address', () => {
  test('reads every filter back', () => {
    const href = historyHref(
      { type: 'EXPENSE', categoryIds: [SNACK.id, NONE.id], channelId: 'none', q: 'กาแฟ' },
      2,
    );
    const params = Object.fromEntries(new URL(href, 'http://x').searchParams);
    expect(readFilters(params)).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
      type: 'EXPENSE',
      categoryIds: [SNACK.id, NONE.id],
      channelId: 'none',
      q: 'กาแฟ',
    });
  });

  test.each([
    [{ from: '2026-12-10', to: '2026-12-01' }],
    [{ from: '2025-01-01', to: '2026-12-31' }],
    [{ from: 'abc', to: '2026-12-01' }],
    [{ from: '2026-12-10' }],
  ])('an unusable range %j falls back to this month', (params) => {
    expect(readFilters(params)).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
  });

  test('values that cannot be used are ignored', () => {
    expect(
      readFilters({ type: 'BOTH', categoryIds: `abc,${SNACK.id}`, channelId: 'x', q: ['a', 'b'] }),
    ).toEqual({ ...defaultFilters(), categoryIds: [SNACK.id] });
  });
});

describe('the URL changes a moment after each choice', () => {
  const LAG = 500;
  const START = '/history?from=2026-12-01&to=2026-12-31';

  async function showLagging(lag = LAG, start = START) {
    vi.useFakeTimers({ now: new Date('2026-11-30T17:30:00Z') });
    const lagging = createLaggingRouter(start, lag);
    replace.mockImplementation(lagging.replace);
    // ใน vitest next/link เป็นตัวของ Pages Router ซึ่งเรียก onNavigate เฉพาะตอนมี RouterContext
    // (แอปจริงใช้ตัวของ App Router ซึ่งเรียก onNavigate ก่อนเปลี่ยนหน้าเหมือนกัน)
    const pagesRouter = {
      ...router,
      asPath: '/history',
      pathname: '/history',
      query: {},
      isReady: true,
      prefetch: vi.fn(() => Promise.resolve()),
    } as unknown as NextRouter;
    renderPage(
      <RouterContext.Provider value={pagesRouter}>
        <lagging.Host>
          {(url) => (
            <HistoryView filters={readFilters(Object.fromEntries(url.searchParams))} page={1} />
          )}
        </lagging.Host>
      </RouterContext.Provider>,
    );
    await tick(0);
    return lagging;
  }
  const box = () => screen.getByRole<HTMLInputElement>('searchbox');
  const type = (text: string) => typeInto(box(), text);
  const click = clickOn;
  const chooseExpense = async () => {
    await click(chip(/^ประเภท:/));
    await click(within(screen.getByRole('dialog')).getByRole('button', { name: 'รายจ่าย' }));
  };
  const settle = () => tick(SEARCH_DELAY_MS + LAG * 2);

  test('a search then a type before the URL changes keeps both', async () => {
    const router = await showLagging();
    await type('min');
    await tick(SEARCH_DELAY_MS);
    await chooseExpense();
    await settle();
    expect(router.url()).toBe(`${START}&type=EXPENSE&q=min`);
    expect(box().value).toBe('min');
    expect(chip(/^ประเภท: รายจ่าย/)).toBeTruthy();
  });

  test('a type then a search before the URL changes keeps both', async () => {
    const router = await showLagging();
    await chooseExpense();
    await type('min');
    await settle();
    expect(router.url()).toBe(`${START}&type=EXPENSE&q=min`);
    expect(chip(/^ประเภท: รายจ่าย/)).toBeTruthy();
  });

  test('keeps typing while the URL catches up with an older search', async () => {
    const router = await showLagging(SEARCH_DELAY_MS / 4);
    await type('มิ');
    await tick(SEARCH_DELAY_MS);
    await type('มิน');
    await tick(SEARCH_DELAY_MS / 2);
    expect(router.url()).toBe(`${START}&q=มิ`);
    expect(box().value).toBe('มิน');
    await settle();
    expect(router.url()).toBe(`${START}&q=มิน`);
  });

  test('clearing the filters with text not sent yet empties the box and the URL', async () => {
    replies({ '/transactions': EMPTY_PAGE });
    const router = await showLagging(LAG, `${START}&q=zzz`);
    await type('zzzx');
    await click(screen.getByRole('link', { name: 'ล้างตัวกรอง' }));
    expect(box().value).toBe('');
    await settle();
    expect(router.url()).toBe(decodeURIComponent(historyHref(defaultFilters())));
    expect(box().value).toBe('');
  });

  test('clearing the filters while a search is on its way drops that search', async () => {
    replies({ '/transactions': EMPTY_PAGE });
    const router = await showLagging(LAG, `${START}&q=zzz`);
    await type('zzzy');
    await tick(SEARCH_DELAY_MS);
    await click(screen.getByRole('link', { name: 'ล้างตัวกรอง' }));
    await settle();
    expect(router.url()).toBe(decodeURIComponent(historyHref(defaultFilters())));
    expect(box().value).toBe('');
  });

  test('cmd + click on "ล้างตัวกรอง" leaves this page alone (opens a new tab instead)', async () => {
    replies({ '/transactions': EMPTY_PAGE });
    const router = await showLagging(LAG, `${START}&q=zzz`);
    await act(() => {
      fireEvent.click(screen.getByRole('link', { name: 'ล้างตัวกรอง' }), { metaKey: true });
      return Promise.resolve();
    });
    await settle();
    expect(replace).not.toHaveBeenCalled();
    expect(router.url()).toBe(`${START}&q=zzz`);
    expect(box().value).toBe('zzz');
  });
});
