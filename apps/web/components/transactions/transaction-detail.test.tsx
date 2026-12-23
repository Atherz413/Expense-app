import type { Transaction } from '@expense/shared';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { TransactionDetail } from './transaction-detail';

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const id = testId(1);
const meal = { id: testId(100), name: 'มื้อหลัก', isProtected: false };
const uncategorized = { id: testId(101), name: 'ไม่ระบุหมวด', isProtected: true };
const saved: Transaction = {
  id,
  type: 'EXPENSE',
  amount: '1045.00',
  date: '2026-12-09',
  note: 'ชานม',
  source: 'MANUAL',
  recurringItemId: null,
  receiptId: null,
  category: meal,
  paymentChannel: null,
};

beforeEach(() => {
  vi.resetAllMocks();
});

function show(reply: unknown) {
  const full = { type: 'EXPENSE', costType: 'FLEXIBLE' };
  replyToGet({
    [`/transactions/${id}`]: reply,
    '/categories': [
      { ...meal, ...full },
      { ...uncategorized, ...full },
    ],
    '/categories/frequent': [{ ...meal, ...full }],
    '/payment-channels': [],
  });
  renderPage(<TransactionDetail id={id} />);
}
const amount = () => screen.findByLabelText<HTMLInputElement>('จำนวนเงิน');
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));

test('a transaction from a slip links to it, others do not', async () => {
  show({ ...saved, source: 'RECEIPT', receiptId: testId(7) });
  const link = await screen.findByRole('link', { name: 'ดูสลิป' });
  expect(link.getAttribute('href')).toBe(`/slips/${testId(7)}`);
  cleanup();
  show(saved);
  await amount();
  expect(screen.queryByRole('link', { name: 'ดูสลิป' })).toBeNull();
});

test('shows a skeleton while loading', () => {
  show(new Promise(() => undefined));
  api.get.mockReturnValue(new Promise(() => undefined));
  expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
  expect(screen.queryByText('ไม่พบรายการนี้')).toBeNull();
  expect(screen.queryByText('โหลดข้อมูลไม่สำเร็จ')).toBeNull();
});

test.each([
  ['MANUAL', 'บันทึกเอง'],
  ['RECEIPT', 'สลิป'],
  ['RECURRING', 'รายการประจำ'],
] as const)('source %s is shown as %s', async (source, label) => {
  show({ ...saved, source });
  expect((await screen.findByText(/แหล่งที่มา/)).textContent).toBe(`แหล่งที่มา: ${label}`);
  const isLocked = source === 'RECURRING';
  expect(screen.getByRole<HTMLInputElement>('radio', { name: 'รายรับ' }).disabled).toBe(isLocked);
});

test('a recurring payment links to its recurring item, unless that item is deleted', async () => {
  const linkName = 'ดูรายการประจำ';
  show({ ...saved, source: 'RECURRING', recurringItemId: testId(90) });
  expect((await screen.findByRole('link', { name: linkName })).getAttribute('href')).toBe(
    `/recurring/${testId(90)}`,
  );
  cleanup();
  show({ ...saved, source: 'RECURRING', recurringItemId: null });
  await screen.findByText(/แหล่งที่มา/);
  expect(screen.queryByRole('link', { name: linkName })).toBeNull();
});

test('a transaction in uncategorized can be saved without choosing a new category', async () => {
  show({ ...saved, category: uncategorized });
  api.put.mockResolvedValue({
    data: { ...saved, category: uncategorized, amount: '54.00' },
  });
  const field = await amount();
  expect(field.value).toBe('1,045.00');
  const chip = await screen.findByRole('button', { name: 'ไม่ระบุหมวด' });
  expect(chip.getAttribute('aria-pressed')).toBe('true');

  await userEvent.clear(field);
  await userEvent.type(field, '54');
  await press('บันทึกการแก้ไข');
  expect(await screen.findByText('บันทึกการแก้ไขแล้ว')).toBeTruthy();
  expect(api.put).toHaveBeenCalledExactlyOnceWith(`/transactions/${id}`, {
    type: 'EXPENSE',
    amount: '54.00',
    date: '2026-12-09',
    categoryId: uncategorized.id,
    paymentChannelId: null,
    note: 'ชานม',
  });
  // อยู่หน้าเดิมและบันทึกซ้ำได้
  expect(replace).not.toHaveBeenCalled();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'บันทึกการแก้ไข' }).disabled).toBe(
    false,
  );
});

test('adding a channel does not save the edits by itself', async () => {
  show(saved);
  await userEvent.click(await screen.findByLabelText('ช่องทางชำระเงิน'));
  await press('เพิ่มช่องทาง');
  api.post.mockResolvedValue({ data: { id: testId(50), name: 'KBank' } });
  const dialog = within(screen.getByRole('dialog', { name: 'เพิ่มช่องทาง' }));
  await userEvent.type(dialog.getByLabelText('ชื่อช่องทาง'), 'KBank');
  await userEvent.click(dialog.getByRole('button', { name: 'เพิ่มช่องทาง' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(api.post).toHaveBeenCalledOnce();
  expect(api.put).not.toHaveBeenCalled();
});

test('deleting asks first, then goes back to the history', async () => {
  show(saved);
  api.delete.mockResolvedValue({});
  await press('ลบรายการ');
  const dialog = await screen.findByRole('dialog', { name: 'ลบรายการนี้?' });
  expect(dialog.textContent).toContain('มื้อหลัก · −฿1,045.00 · 9 Dec 2026');
  expect(api.delete).not.toHaveBeenCalled();
  await userEvent.click(within(dialog).getByRole('button', { name: 'ลบรายการ' }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/history'));
  expect(api.delete).toHaveBeenCalledExactlyOnceWith(`/transactions/${id}`);
});

test.each([404, 400])('status %i means there is no such transaction', async (status) => {
  show(apiError(status, 'ไม่พบรายการนี้'));
  expect(await screen.findByText('ไม่พบรายการนี้')).toBeTruthy();
  const link = screen.getByRole('link', { name: 'กลับไปประวัติรายการ' });
  expect(link.getAttribute('href')).toBe('/history');
});

test('another error can be tried again', async () => {
  show(new Error('network'));
  expect(await screen.findByRole('button', { name: 'ลองใหม่' })).toBeTruthy();
});
