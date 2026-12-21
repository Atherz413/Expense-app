'use client';

import { formatDate, NO_CHANNEL, type TransactionType } from '@expense/shared';
import { ChevronDown, Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { ButtonLink } from '@/components/ui/button';
import { useCategories } from '@/lib/api/categories';
import { useChannels } from '@/lib/api/payment-channels';
import { type HistoryFilters, isDefaultFilter } from '@/lib/history-path';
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

/** ช่องค้นหา + chip ตัวกรอง เปลี่ยนแล้วมีผลทันที (spec v2.38 ข้อ 10 F3) */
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
    <section aria-label="ตัวกรอง" className="flex flex-col gap-3">
      <SearchBox value={filters.q} onSearch={(q) => onChange({ ...filters, q })} />
      <div className="flex flex-wrap gap-2">
        <FilterChip
          label="ช่วงวันที่"
          value={`${formatDate(filters.from)} – ${formatDate(filters.to)}`}
          onOpen={() => setOpen('range')}
        />
        <FilterChip
          label="ประเภท"
          value={filters.type ? TYPE_LABEL[filters.type] : 'ทั้งหมด'}
          active={filters.type !== null}
          onOpen={() => setOpen('type')}
        />
        <FilterChip
          label="หมวด"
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
      {!isDefaultFilter(filters) && (
        <ButtonLink variant="secondary" href="/history" className="self-start">
          ล้างตัวกรอง
        </ButtonLink>
      )}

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

function SearchBox({ value, onSearch }: { value: string; onSearch: (q: string) => void }) {
  const id = useId();
  const [text, setText] = useState(value);
  // URL เปลี่ยนจากที่อื่น (ล้างตัวกรอง / ย้อนกลับ) → ช่องค้นหาตาม
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setText(value);
  }

  useEffect(() => {
    const q = text.trim();
    if (q === value) return;
    const timer = setTimeout(() => onSearch(q), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, value, onSearch]);

  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        ค้นหาในหมายเหตุ
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-muted"
      />
      <input
        id={id}
        type="search"
        value={text}
        maxLength={100}
        placeholder="ค้นหาในหมายเหตุ"
        onChange={(event) => setText(event.target.value)}
        className="h-12 w-full rounded-md border-2 border-ink bg-card pr-3 pl-10 text-base placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      />
    </div>
  );
}

type FilterChipProps = { label: string; value: string; active?: boolean; onOpen: () => void };

/** chip ตัวกรอง: กดได้จึงเอียงแบบปุ่มรอง / มีค่าที่ไม่ใช่ "ทั้งหมด" → พื้นกรมท่า (design-system 0, 1.1) */
function FilterChip({ label, value, active = false, onOpen }: FilterChipProps) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'group inline-flex min-h-11 max-w-full -skew-x-8 cursor-pointer items-center rounded-sm border-2 border-ink px-3 text-sm shadow-hard-sm',
        'active:translate-[3px] active:shadow-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
        active ? 'bg-ink text-paper' : 'bg-card',
      )}
    >
      <span className="inline-flex min-w-0 skew-x-8 items-center gap-1">
        <span className="truncate">
          {label}: <span className="font-semibold">{value}</span>
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0" />
      </span>
    </button>
  );
}
