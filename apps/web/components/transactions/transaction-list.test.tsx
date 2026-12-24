import type { Transaction } from '@expense/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, renderPage, testId } from '@/test/api';
import { defaultFilters, type HistoryFilters, readPage } from '@/lib/history-path';
import { TransactionList } from './transaction-list';

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const transaction = (number: number, override: Partial<Transaction> = {}): Transaction => ({
  id: testId(number),
  type: 'EXPENSE',
  amount: '65.00',
  date: '2026-12-09',
  note: null,
  source: 'MANUAL',
  recurringItemId: null,
  receiptId: null,
  category: { id: testId(100), name: 'มื้อหลัก', isProtected: false },
  paymentChannel: null,
  ...override,
});
const ITEMS = [
  transaction(1, { note: 'ข้าวมันไก่', paymentChannel: { id: testId(50), name: 'เงินสด' } }),
  transaction(2, { category: { id: testId(101), name: 'ขนม', isProtected: false } }),
  transaction(3, {
    type: 'INCOME',
    amount: '25000.00',
    date: '2026-12-08',
    note: 'โบนัสปลายปี',
    category: { id: testId(102), name: 'โบนัส', isProtected: false },
  }),
];
const page = (data: Transaction[], total = data.length, totalPages = Math.ceil(total / 20)) => ({
  data: { data, total, totalPages },
});

beforeEach(() => {
  // เดือนปัจจุบันตามเวลาไทย = Dec 2026
  vi.useFakeTimers({ now: new Date('2026-12-21T05:00:00Z'), toFake: ['Date'] });
  vi.resetAllMocks();
  api.get.mockResolvedValue(page(ITEMS));
});
afterEach(() => vi.useRealTimers());
const show = (pageNumber = 1, filters: Partial<HistoryFilters> = {}) =>
  renderPage(
    <TransactionList
      filters={{ ...defaultFilters(), ...filters }}
      page={pageNumber}
      onClearFilters={vi.fn()}
    />,
  );

describe('list', () => {
  test('shows a skeleton while loading', () => {
    api.get.mockReturnValue(new Promise(() => undefined));
    show();
    expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
    expect(screen.queryByText('ยังไม่มีรายการ')).toBeNull();
    expect(screen.queryByText('โหลดข้อมูลไม่สำเร็จ')).toBeNull();
  });

  test('one card per day with the category, details and signed amount', async () => {
    show();
    const rowsOf = async (day: string) =>
      within(await screen.findByRole('region', { name: day }))
        .getAllByRole('link')
        .map((link) => link.textContent);
    expect(await rowsOf('9 Dec 2026')).toEqual(['มื้อหลักข้าวมันไก่ · เงินสด−฿65.00', 'ขนม−฿65.00']);
    expect(await rowsOf('8 Dec 2026')).toEqual(['โบนัสโบนัสปลายปี+฿25,000.00']);
    expect(screen.getAllByRole('link')[0]?.getAttribute('href')).toBe(`/history/${testId(1)}`);
  });

  test('asks for this month by default', async () => {
    show();
    await screen.findByText('ขนม');
    expect(api.get).toHaveBeenCalledWith('/transactions', {
      params: { from: '2026-12-01', to: '2026-12-31', page: 1 },
    });
  });

  test('an empty month leads to the record page and comes back here', async () => {
    api.get.mockResolvedValue(page([]));
    show();
    expect(await screen.findByText('ยังไม่มีรายการเดือนนี้')).toBeTruthy();
    expect(screen.getByText('เพิ่มรายรับหรือรายจ่ายแรกของเดือนนี้ได้เลย')).toBeTruthy();
    expect(screen.queryByText('ไม่พบรายการที่ตรงกับตัวกรอง')).toBeNull();
    const link = screen.getByRole('link', { name: 'บันทึกรายการ' });
    expect(link.getAttribute('href')).toBe('/record?from=history');
  });

  test('nothing matching the filters is told apart and can be cleared', async () => {
    api.get.mockResolvedValue(page([]));
    show(1, { q: 'กาแฟ' });
    expect(await screen.findByText('ไม่พบรายการที่ตรงกับตัวกรอง')).toBeTruthy();
    expect(screen.queryByText('ยังไม่มีรายการเดือนนี้')).toBeNull();
    expect(screen.getByText('ลองเปลี่ยนช่วงวันที่หรือตัวกรอง')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'ล้างตัวกรอง' }).getAttribute('href')).toBe('/history');
  });

  test('a custom range that is empty says "in this range"', async () => {
    api.get.mockResolvedValue(page([]));
    show(1, { from: '2026-12-05', to: '2026-12-10' });
    expect(await screen.findByText('ยังไม่มีรายการในช่วงนี้')).toBeTruthy();
  });

  test('the second line is "note · channel" and long text wraps instead of being cut', async () => {
    const long = 'เงินเดือนธันวาคมและโบนัสปลายปีจากบริษัท';
    api.get.mockResolvedValue(
      page([transaction(9, { note: long, paymentChannel: { id: testId(51), name: 'โอนเข้าบัญชี' } })]),
    );
    show();
    const detail = await screen.findByText(`${long} · โอนเข้าบัญชี`);
    expect(detail.className).not.toMatch(/truncate|ellipsis/);
  });

  test('an error can be tried again', async () => {
    api.get.mockRejectedValueOnce(new Error('network'));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'ลองใหม่' }));
    expect(await screen.findByText('ขนม')).toBeTruthy();
  });
});

describe('row menu', () => {
  const open = async (item: string) => {
    show();
    const [menu] = await screen.findAllByRole('button', { name: /^ตัวเลือกเพิ่มเติม มื้อหลัก/ });
    if (menu) await userEvent.click(menu);
    await userEvent.click(screen.getByRole('menuitem', { name: item }));
  };

  test('edit opens the detail page', async () => {
    await open('แก้ไข');
    expect(push).toHaveBeenCalledWith(`/history/${testId(1)}`);
  });

  test('delete says which transaction and removes it', async () => {
    api.delete.mockResolvedValue({});
    await open('ลบ');
    const dialog = await screen.findByRole('dialog', { name: 'ลบรายการนี้?' });
    expect(dialog.textContent).toContain('มื้อหลัก · −฿65.00 · 9 Dec 2026');
    api.get.mockResolvedValue(page(ITEMS.slice(1)));
    await userEvent.click(within(dialog).getByRole('button', { name: 'ลบรายการ' }));
    await waitFor(() => expect(screen.queryByText('มื้อหลัก')).toBeNull());
    expect(api.delete).toHaveBeenCalledExactlyOnceWith(`/transactions/${testId(1)}`);
    expect(screen.getByText('ลบรายการแล้ว')).toBeTruthy();
  });
});

describe('pages', () => {
  test('asks for the page and links to the others', async () => {
    api.get.mockResolvedValue(page(ITEMS, 45));
    show(2);
    expect(await screen.findByText('หน้า 2 จาก 3')).toBeTruthy();
    expect(api.get).toHaveBeenCalledWith('/transactions', {
      params: { from: '2026-12-01', to: '2026-12-31', page: 2 },
    });
    expect(screen.getByRole('link', { name: 'ถัดไป ›' }).getAttribute('href')).toBe(
      '/history?page=3',
    );
  });

  test('the other pages keep the filters', async () => {
    api.get.mockResolvedValue(page(ITEMS, 45));
    show(1, { type: 'EXPENSE', channelId: 'none' });
    await screen.findByText('หน้า 1 จาก 3');
    expect(api.get).toHaveBeenCalledWith('/transactions', {
      params: { from: '2026-12-01', to: '2026-12-31', type: 'EXPENSE', channelId: 'none', page: 1 },
    });
    expect(screen.getByRole('link', { name: 'ถัดไป ›' }).getAttribute('href')).toBe(
      '/history?from=2026-12-01&to=2026-12-31&type=EXPENSE&channelId=none&page=2',
    );
  });

  // เช่น ลบรายการสุดท้ายของหน้า 3
  test('a page with nothing left goes to the last page that has something', async () => {
    api.get.mockResolvedValue(page([], 40));
    show(3);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/history?page=2'));
    expect(screen.queryByText('ยังไม่มีรายการเดือนนี้')).toBeNull();
  });

  // หน้า 3 เคยว่างและถูกจำไว้ แต่ตอนนี้มีรายการแล้ว
  test('an old empty page is checked again before going elsewhere', async () => {
    api.get.mockResolvedValue(page([], 40));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const open = () =>
      render(
        <QueryClientProvider client={client}>
          <TransactionList filters={defaultFilters()} page={3} onClearFilters={vi.fn()} />
        </QueryClientProvider>,
      );
    const first = open();
    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    first.unmount();
    replace.mockClear();

    api.get.mockResolvedValue(page(ITEMS, 43));
    open();
    expect(await screen.findByText('ขนม')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  test.each([undefined, 'abc', '0', '-1', '1.5', '999999999999', ['2', '3']])(
    'the address ?page=%j shows page 1',
    (value) => expect(readPage(value)).toBe(1),
  );
  test('the address ?page=2 shows page 2', () => expect(readPage('2')).toBe(2));
});
