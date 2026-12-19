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
};

/** ใส่ลูกน้ำให้ตอนออกจากช่อง ตอนพิมพ์แสดงตามที่พิมพ์ (design-system ข้อ 5.2 #1) */
export function AmountField({ value, onChange, error, autoFocus }: AmountFieldProps) {
  const [isEditing, setIsEditing] = useState(false);
  const normalized = amountSchema.safeParse(value).data;
  return (
    <Field label="จำนวนเงิน" error={error}>
      {(control) => (
        <div className="relative">
          <span
            aria-hidden
            className="absolute inset-y-0 left-4 flex items-center font-heading text-[32px] font-semibold text-ink-muted"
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
            value={isEditing || !normalized ? value : groupThousands(normalized)}
            onFocus={() => setIsEditing(true)}
            onBlur={() => setIsEditing(false)}
            // วางยอดจากแอปอื่นมักมีลูกน้ำ ฿ หรือช่องว่างติดมา
            onChange={(event) => onChange(event.target.value.replace(/[,฿\s]/g, ''))}
            className={cn(
              controlClass,
              'h-16 pr-4 pl-12 font-heading text-[32px] font-semibold tabular-nums',
            )}
          />
        </div>
      )}
    </Field>
  );
}
