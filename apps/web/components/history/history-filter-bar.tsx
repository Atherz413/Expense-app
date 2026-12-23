'use client';

import { formatDate, NO_CHANNEL, type TransactionType } from '@expense/shared';
import { Calendar, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { SearchBox } from '@/components/ui/search-box';
import { useCategories } from '@/lib/api/categories';
import { useChannels } from '@/lib/api/payment-channels';
import type { HistoryFilters } from '@/lib/history-path';
import { cn } from '@/lib/utils';
import { CategoryFilterDialog, ChannelFilterDialog, TypeFilterDialog } from './filter-dialogs';
import { DateRangeDialog } from './date-range-dialog';

type HistoryFilterBarProps = {
  filters: HistoryFilters;
  onChange: (next: HistoryFilters) => void;
};

/** หน่วงก่อนค้นหา ไม่ให้ยิง api ทุกตัวอักษรที่พิมพ์ */
export const SEARCH_DELAY_MS = 400;

const TYPE_LABEL: Record<TransactionType, string> = { EXPENSE: 'รายจ่าย', INCOME: 'รายรับ' };

type OpenDialog = 'range' | 'type' | 'category' | 'channel' | null;

/** ช่องค้นหา + chip ตัวกรอง เปลี่ยนแล้วมีผลทันที / ปุ่มล้างตัวกรองมีแค่ตอนกรองแล้วไม่เจอ (spec v2.39 ข้อ 10 F3) */
export function HistoryFilterBar({ filters, onChange }: HistoryFilterBarProps) {
  const [open, setOpen] = useState<OpenDialog>(null);
  const categories = useCategories();
  const channels = useChannels();
  const close = () => setOpen(null);

  const categoryLabel = (() => {
    const [first, ...rest] = filters.categoryIds;
    if (!first) return 'ทั้งหมด';
    if (rest.length > 0) return `${filters.categoryIds.length} หมวด`;
    return categories.data?.find((category) => category.id === first)?.name ?? '1 หมวด';
  })();
  const channelLabel =
    filters.channelId === null
      ? 'ทั้งหมด'
      : filters.channelId === NO_CHANNEL
        ? 'ไม่ระบุช่องทาง'
        : (channels.data?.find((channel) => channel.id === filters.channelId)?.name ?? '1 ช่องทาง');

  /** เปลี่ยนประเภทแล้วล้างหมวดที่เป็นคนละประเภท */
  function changeType(type: TransactionType | null) {
    const typeOf = new Map(categories.data?.map((category) => [category.id, category.type]));
    const categoryIds =
      type === null
        ? filters.categoryIds
        : filters.categoryIds.filter((id) => (typeOf.get(id) ?? type) === type);
    onChange({ ...filters, type, categoryIds });
  }

  return (
    <section aria-label="ตัวกรอง" className="flex flex-col gap-2">
      <SearchBox
        value={filters.q}
        onSearch={(q) => onChange({ ...filters, q })}
        label="ค้นหาในบันทึกช่วยจำ"
        placeholder="ค้นหาในบันทึกช่วยจำ"
        delayMs={SEARCH_DELAY_MS}
      />
      <div className="flex flex-wrap items-center gap-2">
        <FilterChip
          label="ช่วงวันที่"
          value={`${formatDate(filters.from)} – ${formatDate(filters.to)}`}
          active
          icon={Calendar}
          onOpen={() => setOpen('range')}
        />
        <FilterChip
          label="ประเภท"
          value={filters.type ? TYPE_LABEL[filters.type] : 'ทั้งหมด'}
          active={filters.type !== null}
          onOpen={() => setOpen('type')}
        />
        <FilterChip
          label="หมวดหมู่"
          value={categoryLabel}
          active={filters.categoryIds.length > 0}
          onOpen={() => setOpen('category')}
        />
        <FilterChip
          label="ช่องทาง"
          value={channelLabel}
          active={filters.channelId !== null}
          onOpen={() => setOpen('channel')}
        />
      </div>

      {open === 'range' && (
        <DateRangeDialog
          from={filters.from}
          to={filters.to}
          onClose={close}
          onApply={(range) => onChange({ ...filters, ...range })}
        />
      )}
      <TypeFilterDialog
        open={open === 'type'}
        onClose={close}
        value={filters.type}
        onSelect={changeType}
      />
      {open === 'category' && (
        <CategoryFilterDialog
          onClose={close}
          type={filters.type}
          value={filters.categoryIds}
          onApply={(categoryIds) => onChange({ ...filters, categoryIds })}
        />
      )}
      <ChannelFilterDialog
        open={open === 'channel'}
        onClose={close}
        value={filters.channelId}
        onSelect={(channelId) => onChange({ ...filters, channelId })}
      />
    </section>
  );
}

type FilterChipProps = {
  label: string;
  value: string;
  active: boolean;
  icon?: LucideIcon;
  onOpen: () => void;
};

/**
 * chip ตัวกรอง (design-system 8.2 #2): ไม่เอียง ขอบ 2 มุม 4 px 12 py 4 Plex 500 12 + "▾"
 * กำลังกรอง (และ chip ช่วงวันที่) พื้นกรมท่าไม่มีเงา / ปกติพื้นขาว เงา 2 px / พื้นที่กดสูง 44
 */
function FilterChip({ label, value, active, icon: Icon, onOpen }: FilterChipProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${label}: ${value}`}
      className={cn(
        'relative inline-flex max-w-full cursor-pointer items-center gap-1 rounded-md border-2 border-ink px-3 py-1 text-xs font-medium',
        'after:absolute after:inset-x-0 after:-inset-y-2 active:translate-[2px] active:shadow-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
        active ? 'bg-ink text-paper' : 'bg-card shadow-hard-xs',
      )}
    >
      {Icon && <Icon aria-hidden className="size-3 shrink-0" />}
      <span className={cn('truncate', Icon && 'tabular-nums')}>
        {Icon ? value : `${label}: ${value} ▾`}
      </span>
    </button>
  );
}
