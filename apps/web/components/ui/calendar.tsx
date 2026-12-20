'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker } from 'react-day-picker';

type CalendarProps = {
  /** "YYYY-MM-DD" ทั้งหมด */
  value: string;
  max: string;
  onChange: (date: string) => void;
};

const navButtonClass =
  'flex size-11 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-ink ' +
  'aria-disabled:invisible';

const formatCaption = (month: Date) =>
  month.toLocaleDateString('en-US', { month: 'short', year: 'numeric', calendar: 'gregory' });

/**
 * ปฏิทิน ค.ศ. ภาษาอังกฤษ วันหลัง max กดไม่ได้ (design-system ข้อ 5.2 #4)
 * ไม่ใช้ <input type="date"> เพราะเครื่องภาษาไทยอาจแสดงปี พ.ศ.
 */
export function Calendar({ value, max, onChange }: CalendarProps) {
  const selected = toLocalDate(value);
  const lastDay = toLocalDate(max);
  return (
    <DayPicker
      mode="single"
      required
      autoFocus
      selected={selected}
      onSelect={(date) => onChange(fromLocalDate(date))}
      defaultMonth={selected}
      today={lastDay}
      endMonth={lastDay}
      disabled={{ after: lastDay }}
      formatters={{ formatCaption }}
      labels={{ labelPrevious: () => 'เดือนก่อนหน้า', labelNext: () => 'เดือนถัดไป' }}
      components={{
        Chevron: ({ orientation }) =>
          orientation === 'left' ? (
            <ChevronLeft aria-hidden className="size-5" />
          ) : (
            <ChevronRight aria-hidden className="size-5" />
          ),
      }}
      classNames={{
        root: 'p-2',
        months: 'relative',
        nav: 'absolute inset-x-0 top-0 flex justify-between',
        button_previous: navButtonClass,
        button_next: navButtonClass,
        month_caption: 'flex h-11 items-center justify-center font-heading font-semibold',
        month_grid: 'w-full table-fixed border-collapse',
        weekday: 'h-9 text-[13px] font-normal text-ink-secondary',
        day: 'p-0 text-center',
        day_button:
          'h-11 w-full cursor-pointer rounded-md tabular-nums active:bg-accent ' +
          'focus-visible:outline-2 focus-visible:outline-ink disabled:cursor-not-allowed',
        today: 'font-semibold underline underline-offset-4',
        selected: '[&>button]:bg-ink [&>button]:text-paper',
        disabled: 'text-ink-muted opacity-50',
      }}
    />
  );
}

/** สร้างจากตัวเลขปี เดือน วัน เพราะ new Date('2026-12-17') เป็นเวลา UTC วันจะเลื่อนในบางประเทศ */
function toLocalDate(date: string): Date {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function fromLocalDate(date: Date): string {
  const pad = (number: number, length: number) => String(number).padStart(length, '0');
  return [pad(date.getFullYear(), 4), pad(date.getMonth() + 1, 2), pad(date.getDate(), 2)].join(
    '-',
  );
}
