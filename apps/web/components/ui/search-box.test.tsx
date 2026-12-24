import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SearchBox } from './search-box';

/**
 * หน้าแม่ส่ง value = คำค้นล่าสุดที่เลือก จึงเปลี่ยนทันทีหลัง onSearch (useUrlFilter)
 * กรณีที่ URL ตามมาช้าทดสอบที่หน้าแม่: user-list.test.tsx และ history-view.test.tsx
 */
const DELAY = 300;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function setup(initial = '') {
  const onSearch = vi.fn<(q: string) => void>();
  let setFromOutside: (value: string) => void = () => undefined;
  function Parent() {
    const [value, setValue] = useState(initial);
    setFromOutside = setValue;
    return (
      <SearchBox
        value={value}
        // ฟังก์ชันใหม่ทุก render เหมือนหน้าจริง
        onSearch={(q) => {
          onSearch(q);
          setValue(q);
        }}
        label="ค้นหาผู้ใช้"
        placeholder="ค้นหาชื่อหรืออีเมล"
        delayMs={DELAY}
      />
    );
  }
  render(<Parent />);
  const input = () => screen.getByRole<HTMLInputElement>('searchbox');
  // callback ไม่ใช่ async act จึงทำงานจบทันที ไม่ต้องรอ
  const run = (callback: () => void) => {
    void act(() => {
      callback();
    });
  };
  return {
    onSearch,
    input,
    type: (text: string) => fireEvent.change(input(), { target: { value: text } }),
    /** value เปลี่ยนจากที่อื่น เช่น ล้างตัวกรอง / ย้อนกลับ / ไปข้างหน้า */
    outside: (value: string) => run(() => setFromOutside(value)),
    wait: () => run(() => vi.advanceTimersByTime(DELAY)),
  };
}

test('waits for typing to stop, then searches the trimmed text', () => {
  const box = setup();
  box.type(' มิ');
  expect(box.onSearch).not.toHaveBeenCalled();
  box.wait();
  expect(box.onSearch).toHaveBeenCalledExactlyOnceWith('มิ');
});

test('keeps typing after a search lands', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  expect(box.onSearch).toHaveBeenLastCalledWith('มิ');

  box.type('มิน');
  expect(box.input().value).toBe('มิน');
  box.wait();
  expect(box.onSearch).toHaveBeenLastCalledWith('มิน');
});

test('keeps the text through two searches in a row', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  box.type('มิน');
  box.wait();
  box.type('มินท');
  expect(box.input().value).toBe('มินท');
  box.wait();
  expect(box.onSearch).toHaveBeenLastCalledWith('มินท');
  expect(box.onSearch).toHaveBeenCalledTimes(3);
});

test('keeps a trailing space after the search lands', () => {
  const box = setup();
  box.type('สมชาย ');
  box.wait();
  expect(box.onSearch).toHaveBeenLastCalledWith('สมชาย');
  expect(box.input().value).toBe('สมชาย ');
  box.wait();
  expect(box.onSearch).toHaveBeenCalledTimes(1);
});

test('clearing the filters empties the box and drops the unsent text', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  box.type('มินตรา');

  box.outside('');
  expect(box.input().value).toBe('');
  box.wait();
  expect(box.onSearch).toHaveBeenCalledTimes(1);
});

test('back and forward put the box back to the URL', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  box.type('มิน');
  box.wait();

  box.outside('มิ');
  expect(box.input().value).toBe('มิ');
  box.outside('มิน');
  expect(box.input().value).toBe('มิน');
  box.outside('');
  expect(box.input().value).toBe('');
  box.outside('มิ');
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

test('does not send the same search twice when the page renders again', () => {
  const box = setup();
  box.type('มิ');
  box.wait();
  box.outside('มิ');
  box.wait();
  expect(box.onSearch).toHaveBeenCalledTimes(1);
});
