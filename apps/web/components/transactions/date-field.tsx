'use client';

import { formatDate, todayInBangkok } from '@expense/shared';
import { Calendar as CalendarIcon, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Calendar } from '@/components/ui/calendar';
import { Dialog } from '@/components/ui/dialog';
import { PickerField } from '@/components/ui/picker-field';

type DateFieldProps = {
  label: string;
  value: string;
  onChange: (date: string) => void;
  error?: string;
  fromAi?: boolean;
  compact?: boolean;
};

/** เลือกได้ไม่เกินวันนี้ตามเวลาไทย */
export function DateField({ label, value, onChange, error, fromAi, compact }: DateFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <PickerField
        label={label}
        icon={CalendarIcon}
        endIcon={ChevronRight}
        value={formatDate(value)}
        valueClassName="font-heading font-semibold tabular-nums"
        onOpen={() => setIsOpen(true)}
        error={error}
        fromAi={fromAi}
        compact={compact}
      />
      <Dialog open={isOpen} onClose={() => setIsOpen(false)} title="เลือกวันที่" variant="list">
        <Calendar
          value={value}
          max={todayInBangkok()}
          onChange={(date) => {
            onChange(date);
            setIsOpen(false);
          }}
        />
      </Dialog>
    </>
  );
}
