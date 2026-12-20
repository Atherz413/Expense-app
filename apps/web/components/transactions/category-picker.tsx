'use client';

import type { TransactionType } from '@expense/shared';
import { Check, ChevronDown } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { FieldMessage } from '@/components/ui/field';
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
};

/** 5 หมวดที่ใช้บ่อยแตะเดียวเลือกได้ ที่เหลืออยู่ใน "ทั้งหมด" (spec ข้อ 10 F1) */
export function CategoryPicker({ type, value, onChange, error, current }: CategoryPickerProps) {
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
      <span id={labelId} className="mb-1.5 block text-sm">
        หมวด
      </span>
      <div className="flex flex-wrap gap-2 px-1">
        {frequent.isPending ? (
          <Loading className="flex flex-wrap gap-2">
            {['w-20', 'w-24', 'w-16', 'w-24', 'w-20'].map((width, index) => (
              <Skeleton key={index} className={cn('h-10', width)} />
            ))}
          </Loading>
        ) : (
          shortcuts.map((category) => (
            <Chip
              key={category.id}
              selected={category.id === value}
              onPress={() => onChange(category.id)}
            >
              {category.name}
            </Chip>
          ))
        )}
        <Chip dashed selected={Boolean(otherName)} onPress={() => setIsOpen(true)}>
          {otherName ?? 'ทั้งหมด'}
          <ChevronDown aria-hidden className="size-4" />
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
  onPress: () => void;
  children: ReactNode;
};

/** design-system ข้อ 5.2 #3 */
const Chip = ({ selected, dashed, onPress, children }: ChipProps) => (
  <button
    type="button"
    aria-pressed={selected}
    onClick={onPress}
    className={cn(
      'h-10 max-w-full -skew-x-8 cursor-pointer rounded-sm border-2 border-ink px-3 text-sm font-semibold',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
      selected ? 'bg-ink text-paper' : 'bg-card active:bg-accent',
      dashed && !selected && 'border-dashed',
    )}
  >
    <span className="flex skew-x-8 items-center gap-1">
      {selected && <Check aria-hidden className="size-4 shrink-0" />}
      {children}
    </span>
  </button>
);
