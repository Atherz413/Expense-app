'use client';

import { daysBetween, MAX_RANGE_DAYS } from '@expense/shared';
import { useState } from 'react';
import { DateField } from '@/components/transactions/date-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';

type DateRangeDialogProps = {
  from: string;
  to: string;
  onClose: () => void;
  onApply: (range: { from: string; to: string }) => void;
};

/** ไม่ใช้ <input type="date"> (design-system ข้อ 5.2) / กฎเดียวกับ api: ไม่กลับหัว ไม่เกิน 366 วัน */
export function DateRangeDialog({ from, to, onClose, onApply }: DateRangeDialogProps) {
  const [range, setRange] = useState({ from, to });
  const error =
    range.from > range.to
      ? 'วันสิ้นสุดต้องไม่อยู่ก่อนวันเริ่มต้น'
      : daysBetween(range.from, range.to) > MAX_RANGE_DAYS - 1
        ? `ช่วงวันที่กว้างได้ไม่เกิน ${MAX_RANGE_DAYS} วัน`
        : undefined;

  return (
    <Dialog open onClose={onClose} title="ช่วงวันที่">
      <div className="mt-4 flex flex-col gap-4">
        <DateField
          label="ตั้งแต่"
          value={range.from}
          onChange={(date) => setRange((current) => ({ ...current, from: date }))}
        />
        <DateField
          label="ถึง"
          value={range.to}
          onChange={(date) => setRange((current) => ({ ...current, to: date }))}
          error={error}
        />
      </div>
      <DialogActions>
        <Button variant="secondary" onClick={onClose}>
          ยกเลิก
        </Button>
        <Button
          disabled={Boolean(error)}
          onClick={() => {
            onApply(range);
            onClose();
          }}
        >
          ใช้ช่วงนี้
        </Button>
      </DialogActions>
    </Dialog>
  );
}
