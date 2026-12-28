import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { Mascot } from './mascot';

test.each([
  ['happy', 'ยิ้ม'],
  ['worried', 'กังวล'],
  ['shocked', 'ตกใจ'],
  ['dazed', 'ตาลอย'],
  ['error', 'โหลดไม่สำเร็จ'],
] as const)('%s shows its own picture', (mood, spoken) => {
  const { container } = render(<Mascot mood={mood} />);
  const mascot = screen.getByRole('img', { name: `มาสคอต หน้า${spoken}` });
  expect(mascot.getAttribute('data-mood')).toBe(mood);
  expect(container.querySelector('img')?.getAttribute('src')).toBe(`/mascot/${mood}.png`);
  // ไม่มีวงเส้นประและป้ายชื่อหน้าของรูปชั่วคราว
  expect(container.querySelector('circle')).toBeNull();
  expect(container.textContent).toBe('');
});

test('loading has no picture and nothing to read out', () => {
  const { container } = render(<Mascot mood="loading" />);
  expect(container.querySelector('img')).toBeNull();
  expect(screen.queryByRole('img')).toBeNull();
});
