import type { RecurringItem } from '@expense/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { api, renderPage, replyToGet, testId } from '@/test/api';
import { RecurringList } from './recurring-list';

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const item = (number: number, override: Partial<RecurringItem> = {}): RecurringItem => ({
  id: testId(number),
  name: 'Netflix',
  amount: '419.00',
  cycle: 'MONTHLY',
  dueDay: 15,
  dueMonth: null,
  mode: 'AUTO',
  nextDueDate: '2027-01-15',
  status: 'PAID',
  ...override,
});
const pageOf = (data: RecurringItem[], total = data.length, totalPages = 1) => ({
  data,
  total,
  totalPages,
});

beforeEach(() => {
  vi.resetAllMocks();
});
const addLink = () => screen.queryByRole('link', { name: 'เพิ่มรายการประจำ' });

test('loading keeps the add button and shows no empty or error text', () => {
  replyToGet({});
  renderPage(<RecurringList page={1} />);
  expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
  expect(addLink()?.getAttribute('href')).toBe('/recurring/new');
  expect(screen.queryByText('ยังไม่มีรายการประจำ')).toBeNull();
});

test('empty explains what to add', async () => {
  replyToGet({ '/recurring-items': pageOf([], 0, 0) });
  renderPage(<RecurringList page={1} />);
  expect(await screen.findByText('ยังไม่มีรายการประจำ')).toBeTruthy();
  expect(screen.getAllByRole('link', { name: 'เพิ่มรายการประจำ' })).toHaveLength(1);
});

test('error can be retried', async () => {
  replyToGet({ '/recurring-items': new Error('network') });
  renderPage(<RecurringList page={1} />);
  expect(await screen.findByText('ไม่สามารถดึงรายการประจำได้ กรุณาลองใหม่อีกครั้ง')).toBeTruthy();
  expect(addLink()).toBeTruthy();
  replyToGet({ '/recurring-items': pageOf([item(1)]) });
  await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
  expect(await screen.findByText('Netflix')).toBeTruthy();
});

test.each([
  ['UPCOMING', 'รอครบกำหนด'],
  ['PAID', 'จ่ายแล้ว'],
  ['OVERDUE', 'เลยกำหนด'],
  ['SKIPPED', 'ข้ามแล้ว'],
] as const)('a row with status %s', async (status, label) => {
  replyToGet({ '/recurring-items': pageOf([item(1, { status })]) });
  renderPage(<RecurringList page={1} />);
  const row = await screen.findByRole('link', { name: /Netflix/ });
  expect(row.getAttribute('href')).toBe(`/recurring/${testId(1)}`);
  expect(row.textContent).toBe(`Netflixตัดอัตโนมัติ฿419.00ทุกเดือน วันที่ 15ถัดไป 15 Jan 2027${label}`);
});

test('a yearly reminder', async () => {
  replyToGet({
    '/recurring-items': pageOf([
      item(1, { name: 'ประกันรถ', cycle: 'YEARLY', dueMonth: 12, mode: 'REMIND' }),
    ]),
  });
  renderPage(<RecurringList page={1} />);
  const row = await screen.findByRole('link', { name: /ประกันรถ/ });
  expect(row.textContent).toContain('เตือนให้จ่าย');
  expect(row.textContent).toContain('ทุกปี 15 Dec');
});

test('pages link to each other', async () => {
  replyToGet({ '/recurring-items': pageOf([item(1)], 21, 2) });
  renderPage(<RecurringList page={1} />);
  expect((await screen.findByRole('link', { name: /ถัดไป ›/ })).getAttribute('href')).toBe(
    '/recurring?page=2',
  );
  expect(api.get).toHaveBeenCalledWith('/recurring-items', { params: { page: 1 } });
});

test('a page past the end goes back to the last page', async () => {
  replyToGet({ '/recurring-items': pageOf([], 20, 1) });
  renderPage(<RecurringList page={2} />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/recurring'));
  expect(screen.queryByText('ยังไม่มีรายการประจำ')).toBeNull();
});
