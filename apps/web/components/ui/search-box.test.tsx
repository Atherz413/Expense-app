import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SearchBox } from './search-box';

const DELAY = 300;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

/** value คือคำค้นใน URL ซึ่งเปลี่ยนตามหลัง onSearch (router.replace ไม่ได้เปลี่ยนทันที) */
function setup(initial = '') {
  const onSearch = vi.fn<(q: string) => void>();
  const box = (value: string) => (
    <SearchBox
      value={value}
      onSearch={onSearch}
      label="ค้นหาผู้ใช้"
      placeholder="ค้นหาชื่อหรืออีเมล"
      delayMs={DELAY}
    />
  );
  const view = render(box(initial));
  const input = () => screen.getByRole<HTMLInputElement>('searchbox');
  return {
    onSearch,
    input,
    type: (text: string) => fireEvent.change(input(), { target: { value: text } }),
    url: (value: string) => view.rerender(box(value)),
    // callback ไม่ใช่ async act จึงทำงานจบทันที ไม่ต้องรอ
    wait: () => {
      void act(() => {
        vi.advanceTimersByTime(DELAY);
      });
    },
  };
}

test('keeps typing when the URL catches up with an older search', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  expect(box.onSearch).toHaveBeenLastCalledWith('มิ');

  box.type('มิน');
  box.url('มิ');
  expect(box.input().value).toBe('มิน');

  box.wait();
  expect(box.onSearch).toHaveBeenLastCalledWith('มิน');
});

test('keeps the text when two searches go out before the URL changes', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  box.type('มิน');
  box.wait();
  box.type('มินท');
  box.url('มิ');
  box.url('มิน');
  expect(box.input().value).toBe('มินท');
  box.wait();
  expect(box.onSearch).toHaveBeenLastCalledWith('มินท');
});

test('keeps a trailing space after the search lands', () => {
  const box = setup();
  box.type('สมชาย ');
  box.wait();
  expect(box.onSearch).toHaveBeenLastCalledWith('สมชาย');

  box.url('สมชาย');
  expect(box.input().value).toBe('สมชาย ');
  box.wait();
  expect(box.onSearch).toHaveBeenCalledTimes(1);
});

test('clearing the filters empties the box and drops the unsent text', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  box.url('มิ');
  box.type('มินตรา');

  box.url('');
  expect(box.input().value).toBe('');
  box.wait();
  expect(box.onSearch).toHaveBeenCalledTimes(1);
});

test('back and forward put the box back to the URL', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  box.url('มิ');
  box.type('มิน');
  box.wait();
  box.url('มิน');

  box.url('มิ');
  expect(box.input().value).toBe('มิ');
  box.url('มิน');
  expect(box.input().value).toBe('มิน');
  box.url('');
  expect(box.input().value).toBe('');
  box.url('มิ');
  expect(box.input().value).toBe('มิ');

  box.wait();
  expect(box.onSearch).toHaveBeenCalledTimes(2);
});

test('opens with the search from the URL', () => {
  const box = setup('สมชาย');
  expect(box.input().value).toBe('สมชาย');
  box.wait();
  expect(box.onSearch).not.toHaveBeenCalled();
});

test('does not send the same search twice while the URL is behind', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  box.url('');
  box.wait();
  expect(box.onSearch).toHaveBeenCalledTimes(1);
});
