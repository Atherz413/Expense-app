import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import NotFound, { metadata } from './not-found';

// proxy พา "/" ไปหน้าแรกของแต่ละ role ให้เอง ปุ่มเดียวจึงใช้ได้ทั้ง USER และ ADMIN
test('explains in Thai and has a way back to the first page', () => {
  render(<NotFound />);
  expect(screen.getByRole('heading', { name: 'ไม่พบหน้านี้' })).toBeTruthy();
  expect(screen.getByText('ลิงก์อาจไม่ถูกต้อง หรือหน้านี้ถูกลบไปแล้ว')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'กลับหน้าแรก' }).getAttribute('href')).toBe('/');
  expect(metadata.title).toBe('ไม่พบหน้านี้');
});
