'use client';

import { MONTHS, type RecurringCycle } from '@expense/shared';
import { Calendar as CalendarIcon, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field';
import { Option, OptionList } from '@/components/ui/option-list';
import { PickerField } from '@/components/ui/picker-field';
import { cn } from '@/lib/utils';

type DueDateFieldsProps = {
  cycle: RecurringCycle;
  /** undefined = ยังไม่เลือก */
  day: number | undefined;
  month: number | null;
  onDayChange: (day: number) => void;
  onMonthChange: (month: number) => void;
  dayError?: string;
  monthError?: string;
};

/** จำนวนวันที่มีแน่ทุกปี Jan–Dec (Feb นับ 28 เพราะ 29 มีเฉพาะปีอธิกสุรทิน) */
const DAYS_EVERY_YEAR = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** วันที่เลือกไม่มีในบางรอบ จึงต้องบอกว่าจะใช้วันสุดท้ายของเดือน (design-system 8.6 #8) */
const isMissingInSomeRounds = (cycle: RecurringCycle, day: number, month: number | null) => {
  if (cycle === 'MONTHLY') return day > Math.min(...DAYS_EVERY_YEAR);
  return month !== null && day > (DAYS_EVERY_YEAR[month - 1] ?? 31);
};

/** ทุกเดือน = วันที่ช่องเดียว / ทุกปี = เดือน + วันที่ข้างกัน (design-system 8.6 #8) */
export function DueDateFields({
  cycle,
  day,
  month,
  onDayChange,
  onMonthChange,
  dayError,
  monthError,
}: DueDateFieldsProps) {
  const [open, setOpen] = useState<'day' | 'month' | null>(null);
  const close = () => setOpen(null);
  return (
    <div>
      <div className={cn('grid gap-2', cycle === 'YEARLY' && 'grid-cols-2')}>
        {cycle === 'YEARLY' && (
          <PickerField
            label="เดือนที่ครบกำหนด"
            hideLabel
            icon={CalendarIcon}
            endIcon={ChevronDown}
            value={month === null ? 'เลือกเดือน' : (MONTHS[month - 1] ?? '')}
            onOpen={() => setOpen('month')}
            error={monthError}
          />
        )}
        <PickerField
          label="วันที่ครบกำหนด"
          hideLabel
          icon={CalendarIcon}
          endIcon={ChevronDown}
          value={day === undefined ? 'เลือกวันที่' : `วันที่ ${day}`}
          valueClassName="tabular-nums"
          onOpen={() => setOpen('day')}
          error={dayError}
        />
      </div>
      <FieldMessage
        id="due-day-hint"
        hint={
          day !== undefined && isMissingInSomeRounds(cycle, day, month)
            ? 'เดือนที่ไม่มีวันนี้ใช้วันสุดท้ายของเดือน'
            : undefined
        }
      />
      <Dialog open={open === 'month'} onClose={close} title="เลือกเดือน" variant="list">
        <OptionList>
          {MONTHS.map((name, index) => (
            <Option
              key={name}
              selected={index + 1 === month}
              onSelect={() => {
                onMonthChange(index + 1);
                close();
              }}
            >
              {name}
            </Option>
          ))}
        </OptionList>
      </Dialog>
      <Dialog open={open === 'day'} onClose={close} title="เลือกวันที่" variant="list">
        <DayGrid
          value={day}
          onChange={(selected) => {
            onDayChange(selected);
            close();
          }}
        />
      </Dialog>
    </div>
  );
}

/** ช่องละอย่างน้อย 44 × 44 ที่จอ 360: 7 คอลัมน์ชิดกัน ขอบ dialog 8 (design-system 8.6 #8) */
const DayGrid = ({
  value,
  onChange,
}: {
  value: number | undefined;
  onChange: (day: number) => void;
}) => (
  <div className="grid grid-cols-7 p-2">
    {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
      <button
        key={day}
        type="button"
        aria-label={`วันที่ ${day}`}
        aria-pressed={day === value}
        onClick={() => onChange(day)}
        className={cn(
          'h-11 cursor-pointer rounded-md tabular-nums',
          'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink',
          day === value
            ? 'bg-ink text-paper focus-visible:outline-paper'
            : 'hover:bg-paper active:bg-accent',
        )}
      >
        {day}
      </button>
    ))}
  </div>
);
