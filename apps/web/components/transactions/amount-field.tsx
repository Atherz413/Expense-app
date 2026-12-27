'use client';

import { amountSchema, groupThousands } from '@expense/shared';
import { useState } from 'react';
import { controlClass, Field } from '@/components/ui/field';
import { cn } from '@/lib/utils';

type AmountFieldProps = {
  /** ตัวเลขที่พิมพ์ ไม่มีลูกน้ำ */
  value: string;
  onChange: (value: string) => void;
  error?: string;
  autoFocus?: boolean;
  fromAi?: boolean;
  /** ใน dialog บันทึกการจ่าย (design-system 8.6 #10) */
  compact?: boolean;
};

/** ใส่ลูกน้ำให้ตอนออกจากช่อง ตอนพิมพ์แสดงตามที่พิมพ์ (design-system ข้อ 5.2 #1) */
export function AmountField({
  value,
  onChange,
  error,
  autoFocus,
  fromAi,
  compact,
}: AmountFieldProps) {
  // ข้อความในช่องระหว่างพิมพ์ ไม่จัดรูปแบบตอนเริ่ม focus เพราะจะทำให้ข้อความที่เลือกไว้หลุด
  const [draft, setDraft] = useState<string | null>(null);
  const normalized = amountSchema.safeParse(value).data;
  return (
    <Field label="จำนวนเงิน" fromAi={fromAi} error={error}>
      {(control) => (
        <div className="relative">
          <span
            aria-hidden
            className={cn(
              'absolute inset-y-0 flex items-center font-heading text-display font-bold text-ink',
              compact ? 'left-3' : 'left-4',
            )}
          >
            ฿
          </span>
          <input
            {...control}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            autoFocus={autoFocus}
            placeholder="0.00"
            value={draft ?? (normalized ? groupThousands(normalized) : value)}
            onBlur={() => setDraft(null)}
            // วางยอดจากแอปอื่นมักมีลูกน้ำ ฿ หรือช่องว่างติดมา
            onChange={(event) => {
              setDraft(event.target.value);
              onChange(event.target.value.replace(/[,฿\s]/g, ''));
            }}
            className={cn(
              controlClass,
              // Stitch: px 16 / py 12 ฿ และตัวเลข Kanit 700 28 / 34 ห่าง 8 → สูง 62
              'font-heading text-display font-bold tabular-nums',
              // dialog บันทึกการจ่ายของ Stitch: px 12 / py 8 ห่าง 4 → สูง 54
              compact ? 'h-[54px] pr-3 pl-9' : 'h-[62px] pr-4 pl-11',
            )}
          />
        </div>
      )}
    </Field>
  );
}
