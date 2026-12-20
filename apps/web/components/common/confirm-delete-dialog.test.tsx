import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { AppToaster } from '@/components/ui/toast';
import { ConfirmDeleteDialog } from './confirm-delete-dialog';

function show(onConfirm: () => Promise<void>) {
  const onClose = vi.fn();
  render(
    <>
      <ConfirmDeleteDialog
        open
        onClose={onClose}
        title="ลบรายการนี้?"
        description="มื้อหลัก · −฿65.00 · 9 Dec 2026"
        confirmLabel="ลบรายการ"
        onConfirm={onConfirm}
      />
      <AppToaster />
    </>,
  );
  return onClose;
}

test('says what will be deleted and cannot be pressed twice or closed while deleting', async () => {
  let finish: () => void = () => undefined;
  const onConfirm = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
  const onClose = show(onConfirm);
  const dialog = screen.getByRole('dialog', { name: 'ลบรายการนี้?' });
  expect(dialog.textContent).toContain('มื้อหลัก · −฿65.00 · 9 Dec 2026');

  await userEvent.dblClick(screen.getByRole('button', { name: 'ลบรายการ' }));
  await userEvent.keyboard('{Escape}');
  expect(onConfirm).toHaveBeenCalledOnce();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'กำลังลบ...' }).disabled).toBe(true);
  finish();
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

test('opens without putting the focus ring on a button', () => {
  show(() => Promise.resolve());
  expect(document.activeElement).toBe(screen.getByRole('dialog'));
});

test('a failed delete keeps the dialog open and can be tried again', async () => {
  const onClose = show(() => Promise.reject(new Error('network')));
  await userEvent.click(screen.getByRole('button', { name: 'ลบรายการ' }));
  expect((await screen.findByText('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่')).textContent).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'ลบรายการ' }).disabled).toBe(false);
});
