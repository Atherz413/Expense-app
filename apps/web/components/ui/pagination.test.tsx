import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { Pagination } from './pagination';

const links = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'));
const show = (page: number, totalPages: number) =>
  render(
    <Pagination
      page={page}
      totalPages={totalPages}
      hrefOf={(target) => `/history?page=${target}`}
    />,
  );

test('hides the button that has nowhere to go', () => {
  const { unmount } = show(1, 3);
  expect(links()).toEqual(['/history?page=2']);
  expect(screen.getByText('หน้า 1 จาก 3')).toBeTruthy();
  unmount();
  show(3, 3);
  expect(links()).toEqual(['/history?page=2']);
  expect(screen.getByRole('link', { name: '‹ ก่อนหน้า' })).toBeTruthy();
});

test.each([0, 1])('shows nothing when there are %i pages', (totalPages) => {
  expect(show(1, totalPages).container.childElementCount).toBe(0);
});
