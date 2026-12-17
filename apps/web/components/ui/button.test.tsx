import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { Button } from './button';

test('calls onClick when pressed', async () => {
  const onClick = vi.fn();
  render(<Button onClick={onClick}>บันทึกรายการ</Button>);
  await userEvent.click(screen.getByRole('button', { name: 'บันทึกรายการ' }));
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('while loading it shows loadingText and ignores presses', async () => {
  const onClick = vi.fn();
  render(
    <Button loading loadingText="กำลังบันทึก..." onClick={onClick}>
      บันทึกรายการ
    </Button>,
  );
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'กำลังบันทึก...' });
  expect(button.disabled).toBe(true);
  await userEvent.click(button);
  expect(onClick).not.toHaveBeenCalled();
});

test('does not submit a form unless type="submit" is set', async () => {
  const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
  render(
    <form onSubmit={onSubmit}>
      <Button variant="secondary">ยกเลิก</Button>
      <Button type="submit">บันทึก</Button>
    </form>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'ยกเลิก' }));
  expect(onSubmit).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'บันทึก' }));
  expect(onSubmit).toHaveBeenCalledTimes(1);
});
