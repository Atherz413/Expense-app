'use client';

import type { TransactionType } from '@expense/shared';
import { Check } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { FieldMessage, fieldLabelClass } from '@/components/ui/field';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { useCategories, useFrequentCategories } from '@/lib/api/categories';
import { cn } from '@/lib/utils';
import { ChooseCategoryDialog } from './choose-category-dialog';

type CategoryPickerProps = {
  type: TransactionType;
  value: string;
  onChange: (categoryId: string) => void;
  error?: string;
  /** หมวดเดิมของรายการที่กำลังแก้ ใช้แสดงชื่อระหว่างที่ยังโหลดหมวดไม่เสร็จ */
  current?: { id: string; name: string };
  /** chip เอียง −8° (Stitch หน้ารายละเอียดรายการ) */
  tilted?: boolean;
};

/** 5 หมวดที่ใช้บ่อยแตะเดียวเลือกได้ ที่เหลืออยู่ใน "ทั้งหมด" (spec ข้อ 10 F1) */
export function CategoryPicker({
  type,
  value,
  onChange,
  error,
  current,
  tilted = false,
}: CategoryPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const labelId = useId();
  const frequent = useFrequentCategories(type);
  const categories = useCategories();

  const shortcuts = frequent.data ?? [];
  const isShortcut = shortcuts.some((category) => category.id === value);
  const chosen = [...(categories.data ?? []), ...(current ? [current] : [])].find(
    (category) => category.id === value,
  );
  const otherName = isShortcut || frequent.isPending ? undefined : chosen?.name;

  return (
    <div role="group" aria-labelledby={labelId} aria-describedby={`${labelId}-message`}>
      <span id={labelId} className={cn('mb-2 block', fieldLabelClass)}>
        หมวดหมู่
      </span>
      <div className="flex flex-wrap gap-2">
        {frequent.isPending ? (
          <Loading className="flex flex-wrap gap-2">
            {['w-20', 'w-24', 'w-16', 'w-24', 'w-20'].map((width, index) => (
              <Skeleton key={index} className={cn('h-8', width)} />
            ))}
          </Loading>
        ) : (
          shortcuts.map((category) => (
            <Chip
              key={category.id}
              selected={category.id === value}
              tilted={tilted}
              onPress={() => onChange(category.id)}
            >
              {category.name}
            </Chip>
          ))
        )}
        <Chip dashed selected={Boolean(otherName)} tilted={tilted} onPress={() => setIsOpen(true)}>
          {otherName ?? 'ทั้งหมด'}
          <span aria-hidden>▾</span>
        </Chip>
      </div>
      <FieldMessage id={`${labelId}-message`} error={error} />
      <ChooseCategoryDialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        type={type}
        value={value}
        onSelect={onChange}
      />
    </div>
  );
}

type ChipProps = {
  selected: boolean;
  dashed?: boolean;
  tilted: boolean;
  onPress: () => void;
  children: ReactNode;
};

/**
 * design-system 8.5 #3: ขอบ 2 มุม 4 `px 12 / py 4` Plex 14 / 20 / ปกติพื้นขาว + เงา 2 px
 * ตัวที่เลือกพื้น `navy-950` + ✓ ไม่มีเงา / "ทั้งหมด ▾" ขอบเส้นประพื้น `paper` ไม่มีเงา
 */
const Chip = ({ selected, dashed, tilted, onPress, children }: ChipProps) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onPress}
    className={cn(
      'max-w-full cursor-pointer rounded-md border-2 border-ink px-3 py-1 text-sm leading-5',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
      'active:translate-1 active:shadow-none',
      tilted && '-skew-x-8',
      selected ? 'bg-ink text-paper' : dashed ? 'border-dashed bg-paper' : 'bg-card shadow-hard-xs',
    )}
  >
    <span className={cn('flex items-center gap-1', tilted && 'skew-x-8')}>
      {selected && <Check aria-hidden className="size-4 shrink-0" strokeWidth={2.5} />}
      {children}
    </span>
  </button>
);
