import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { RowMenu } from './row-menu';

test('edit and delete work with the keyboard alone', async () => {
  const [onEdit, onDelete] = [vi.fn(), vi.fn()];
  render(<RowMenu label="ขนม" onEdit={onEdit} onDelete={onDelete} />);
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'ตัวเลือกเพิ่มเติม ขนม' }));
  await userEvent.keyboard('{Enter}');
  expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['แก้ไข', 'ลบ']);
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(onDelete).toHaveBeenCalledOnce();
  expect(onEdit).not.toHaveBeenCalled();
  expect(screen.queryByRole('menu')).toBeNull();
});
