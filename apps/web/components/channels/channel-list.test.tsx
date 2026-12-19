import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { ChannelList } from './channel-list';

vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const kbank = { id: testId(1), name: 'KBank' };

beforeEach(() => {
  vi.resetAllMocks();
  replyToGet({ '/payment-channels': [kbank] });
});
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

test('shows a skeleton while loading', () => {
  replyToGet({});
  renderPage(<ChannelList />);
  expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
  expect(screen.queryByText('ยังไม่มีช่องทางจ่าย')).toBeNull();
  expect(screen.queryByText('โหลดข้อมูลไม่สำเร็จ')).toBeNull();
});

test('an empty list has one button, and the new channel shows up', async () => {
  replyToGet({ '/payment-channels': [] });
  api.post.mockResolvedValue({ data: kbank });
  renderPage(<ChannelList />);
  await screen.findByText('ยังไม่มีช่องทางจ่าย');
  expect(screen.getAllByRole('button', { name: 'เพิ่มช่องทาง' })).toHaveLength(1);

  await press('เพิ่มช่องทาง');
  const dialog = within(screen.getByRole('dialog', { name: 'เพิ่มช่องทาง' }));
  await userEvent.type(dialog.getByLabelText('ชื่อช่องทาง'), ' KBank ');
  replyToGet({ '/payment-channels': [kbank] });
  await userEvent.click(dialog.getByRole('button', { name: 'เพิ่มช่องทาง' }));
  expect(await screen.findByRole('button', { name: 'KBank' })).toBeTruthy();
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/payment-channels', { name: 'KBank' });
  expect(screen.getByText('เพิ่มช่องทางแล้ว')).toBeTruthy();
});

test('an error can be tried again', async () => {
  replyToGet({ '/payment-channels': new Error('network') });
  renderPage(<ChannelList />);
  await screen.findByText('โหลดข้อมูลไม่สำเร็จ');
  replyToGet({ '/payment-channels': [kbank] });
  await press('ลองใหม่');
  expect(await screen.findByText('KBank')).toBeTruthy();
});

test('pressing a row edits the name', async () => {
  const message = 'มีช่องทางชื่อนี้แล้ว';
  api.patch.mockRejectedValue(apiError(409, message, 'name'));
  renderPage(<ChannelList />);
  await userEvent.click(await screen.findByRole('button', { name: 'KBank' }));
  const dialog = within(screen.getByRole('dialog', { name: 'แก้ไขช่องทาง' }));
  expect(dialog.getByLabelText<HTMLInputElement>('ชื่อช่องทาง').value).toBe('KBank');
  await userEvent.click(dialog.getByRole('button', { name: 'บันทึกการแก้ไข' }));
  expect(await dialog.findByText(message)).toBeTruthy();
});

test('closing a dialog opened from the row menu returns the focus to the menu button', async () => {
  renderPage(<ChannelList />);
  const menu = await screen.findByRole('button', { name: 'ตัวเลือกเพิ่มเติม KBank' });
  await userEvent.click(menu);
  await userEvent.click(screen.getByRole('menuitem', { name: 'ลบ' }));
  await screen.findByRole('dialog');
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(document.activeElement).toBe(menu));
});

test('closing the error message keeps the dialog and what was typed', async () => {
  api.post.mockRejectedValue(new Error('network'));
  renderPage(<ChannelList />);
  await screen.findByText('KBank');
  await press('เพิ่มช่องทาง');
  const dialog = within(screen.getByRole('dialog', { name: 'เพิ่มช่องทาง' }));
  await userEvent.type(dialog.getByLabelText('ชื่อช่องทาง'), 'SCB');
  await userEvent.click(dialog.getByRole('button', { name: 'เพิ่มช่องทาง' }));
  await userEvent.click(await screen.findByLabelText('ปิดการแจ้งเตือน'));
  expect(dialog.getByLabelText<HTMLInputElement>('ชื่อช่องทาง').value).toBe('SCB');
  expect(screen.getByRole('dialog')).toBeTruthy();
});

test('deleting says what happens to the transactions', async () => {
  api.delete.mockResolvedValue({});
  renderPage(<ChannelList />);
  await userEvent.click(await screen.findByRole('button', { name: 'ตัวเลือกเพิ่มเติม KBank' }));
  await userEvent.click(screen.getByRole('menuitem', { name: 'ลบ' }));
  const dialog = await screen.findByRole('dialog', { name: 'ลบช่องทาง KBank?' });
  expect(dialog.textContent).toContain('รายการที่ใช้ช่องทางนี้จะเปลี่ยนเป็นไม่ระบุช่องทาง');
  await userEvent.click(within(dialog).getByRole('button', { name: 'ลบช่องทาง' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(api.delete).toHaveBeenCalledExactlyOnceWith(`/payment-channels/${kbank.id}`);
});
