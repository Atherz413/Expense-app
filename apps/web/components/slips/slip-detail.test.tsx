import type { Receipt } from '@expense/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { toast } from 'sonner';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { SlipDetail } from './slip-detail';

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const id = testId(1);
const slip: Receipt = {
  id,
  status: 'UPLOADED',
  amount: null,
  createdAt: '2026-12-10T17:30:00.000Z', // 11 Dec เวลาไทย
  transactionId: null,
};
const urlOf = (signature: string) => ({
  url: `https://r2.test/slip.jpg?X-Amz-Signature=${signature}`,
  expiresAt: '2026-12-23T05:40:00.000Z',
});

beforeEach(() => {
  cleanup();
  // sonner จำ toast ข้าม test
  toast.dismiss();
  vi.resetAllMocks();
});

const show = (receipt: unknown = slip, image: unknown = urlOf('one')) => {
  replyToGet({ [`/receipts/${id}`]: receipt, [`/receipts/${id}/image-url`]: image });
  renderPage(<SlipDetail id={id} />);
};
const picture = () => screen.findByRole<HTMLImageElement>('img', { name: 'รูปสลิป' });
const deleteButton = () => screen.findByRole('button', { name: 'ลบสลิป' });
const IMAGE_ERROR = 'ไม่สามารถเปิดรูปสลิปได้ กรุณาลองใหม่อีกครั้ง';

test('shows a skeleton while loading', () => {
  api.get.mockReturnValue(new Promise(() => undefined));
  renderPage(<SlipDetail id={id} />);
  expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
});

test('shows the image, upload date and status without leaking the page address', async () => {
  show();
  const image = await picture();
  expect(image.getAttribute('src')).toBe(urlOf('one').url);
  expect(image.getAttribute('referrerpolicy')).toBe('no-referrer');
  expect(screen.getByText('อัปโหลดเมื่อ 11 Dec 2026')).toBeTruthy();
  expect(screen.getByText('อัปโหลดแล้ว')).toBeTruthy();
});

test.each([400, 404])('%i says the slip was not found', async (status) => {
  show(apiError(status, 'ไม่พบสลิปนี้'));
  expect(await screen.findByText('ไม่พบสลิปนี้')).toBeTruthy();
  const back = screen.getByRole('link', { name: 'กลับไปหน้าสลิป' });
  expect(back.getAttribute('href')).toBe('/slips');
});

test('other errors can be retried', async () => {
  show(new Error('network'));
  expect(await screen.findByText('ไม่สามารถดึงสลิปได้ กรุณาลองใหม่อีกครั้ง')).toBeTruthy();
  replyToGet({ [`/receipts/${id}`]: slip, [`/receipts/${id}/image-url`]: urlOf('one') });
  await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
  expect(await picture()).toBeTruthy();
});

test('an image that does not open, such as an expired link, gets a new link on retry', async () => {
  show();
  fireEvent.error(await picture());
  expect(await screen.findByText(IMAGE_ERROR)).toBeTruthy();
  expect(await deleteButton()).toBeTruthy();
  replyToGet({ [`/receipts/${id}/image-url`]: urlOf('two') });
  await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
  await waitFor(async () => expect((await picture()).src).toBe(urlOf('two').url));
});

test('when storage is down the slip can still be deleted', async () => {
  show(slip, apiError(503, 'ที่เก็บรูปใช้งานไม่ได้ชั่วคราว'));
  expect(await screen.findByText(IMAGE_ERROR)).toBeTruthy();
  expect(await deleteButton()).toBeTruthy();
});

test('deleting asks first, then returns to the list', async () => {
  api.delete.mockResolvedValue({});
  show();
  await userEvent.click(await deleteButton());
  const dialog = within(await screen.findByRole('dialog', { name: 'ลบสลิปนี้?' }));
  expect(dialog.getByText('อัปโหลดเมื่อ 11 Dec 2026')).toBeTruthy();
  expect(api.delete).not.toHaveBeenCalled();
  await userEvent.click(dialog.getByRole('button', { name: 'ลบสลิป' }));
  expect(await screen.findByText('ลบสลิปแล้ว')).toBeTruthy();
  expect(api.delete).toHaveBeenCalledWith(`/receipts/${id}`);
  expect(replace).toHaveBeenCalledWith('/slips');
});

test('a slip confirmed meanwhile cannot be deleted: the button goes away', async () => {
  api.delete.mockRejectedValue(apiError(409, 'สลิปนี้ยืนยันแล้ว ลบได้จากรายการที่ผูกอยู่'));
  show();
  await userEvent.click(await deleteButton());
  replyToGet({ [`/receipts/${id}`]: { ...slip, status: 'CONFIRMED', transactionId: testId(9) } });
  const dialog = within(await screen.findByRole('dialog'));
  await userEvent.click(dialog.getByRole('button', { name: 'ลบสลิป' }));
  expect(await screen.findByText('สลิปนี้ยืนยันแล้ว ลบได้จากรายการที่ผูกอยู่')).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'ลบสลิป' })).toBeNull());
  expect(replace).not.toHaveBeenCalled();
});

test('a CONFIRMED slip has no delete button', async () => {
  show({ ...slip, status: 'CONFIRMED', transactionId: testId(9) });
  expect(await picture()).toBeTruthy();
  expect(screen.getByText('ยืนยันแล้ว')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'ลบสลิป' })).toBeNull();
});
