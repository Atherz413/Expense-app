'use client';

import { NO_CHANNEL, type TransactionType } from '@expense/shared';
import { useState } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Option, OptionList } from '@/components/ui/option-list';
import { ListCardSkeleton, Loading } from '@/components/ui/skeleton';
import { useCategories } from '@/lib/api/categories';
import { useChannels } from '@/lib/api/payment-channels';

const TYPES = [
  { value: null, label: 'ทั้งหมด' },
  { value: 'EXPENSE', label: 'รายจ่าย' },
  { value: 'INCOME', label: 'รายรับ' },
] as const;

type SingleSelectProps<Value> = {
  open: boolean;
  onClose: () => void;
  value: Value;
  onSelect: (value: Value) => void;
};

export function TypeFilterDialog({
  open,
  onClose,
  value,
  onSelect,
}: SingleSelectProps<TransactionType | null>) {
  return (
    <Dialog open={open} onClose={onClose} title="ประเภท" variant="list">
      <OptionList>
        {TYPES.map((type) => (
          <Option
            key={type.label}
            selected={type.value === value}
            onSelect={() => {
              onSelect(type.value);
              onClose();
            }}
          >
            {type.label}
          </Option>
        ))}
      </OptionList>
    </Dialog>
  );
}

/** เลือกได้ทีละช่องทาง (SRS FR-70) มี "ไม่ระบุช่องทาง" */
export function ChannelFilterDialog({
  open,
  onClose,
  value,
  onSelect,
}: SingleSelectProps<string | null>) {
  const channels = useChannels();
  const choose = (channelId: string | null) => {
    onSelect(channelId);
    onClose();
  };
  return (
    <Dialog open={open} onClose={onClose} title="ช่องทางจ่าย" variant="list">
      <OptionList>
        <Option selected={value === null} onSelect={() => choose(null)}>
          ทั้งหมด
        </Option>
        <Option selected={value === NO_CHANNEL} onSelect={() => choose(NO_CHANNEL)}>
          ไม่ระบุช่องทาง
        </Option>
        {channels.data?.map((channel) => (
          <Option
            key={channel.id}
            selected={value === channel.id}
            onSelect={() => choose(channel.id)}
          >
            {channel.name}
          </Option>
        ))}
      </OptionList>
      <LoadState query={channels} what="ช่องทาง" />
    </Dialog>
  );
}

type CategoryFilterDialogProps = {
  onClose: () => void;
  /** เลือกประเภทไว้ → แสดงเฉพาะหมวดของประเภทนั้น */
  type: TransactionType | null;
  value: string[];
  onApply: (categoryIds: string[]) => void;
};

/** เลือกได้หลายหมวด มี "ไม่ระบุหมวด" (spec ข้อ 8) กด "ใช้ตัวกรอง" ทีเดียว */
export function CategoryFilterDialog({ onClose, type, value, onApply }: CategoryFilterDialogProps) {
  const categories = useCategories();
  const [selected, setSelected] = useState(() => new Set(value));
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const groups = (['EXPENSE', 'INCOME'] as const)
    .filter((groupType) => type === null || type === groupType)
    .map((groupType) => ({
      type: groupType,
      label: groupType === 'EXPENSE' ? 'รายจ่าย' : 'รายรับ',
      // api เรียงลำดับเดิมและ "ไม่ระบุหมวด" อยู่ท้ายแล้ว
      items: categories.data?.filter((category) => category.type === groupType) ?? [],
    }));

  return (
    <Dialog open onClose={onClose} title="หมวด" variant="list">
      {categories.data &&
        groups.map((group) => (
          <section key={group.type} aria-label={group.label}>
            {type === null && (
              <h3 className="border-b border-border bg-muted px-4 py-1.5 text-[13px] font-semibold text-ink-secondary">
                {group.label}
              </h3>
            )}
            <OptionList>
              {group.items.map((category) => (
                <Option
                  key={category.id}
                  selected={selected.has(category.id)}
                  onSelect={() => toggle(category.id)}
                >
                  {category.name}
                </Option>
              ))}
            </OptionList>
          </section>
        ))}
      <LoadState query={categories} what="หมวด" />
      <div className="sticky bottom-0 flex items-center gap-3 border-t-2 border-ink bg-card p-4 [&>*:last-child]:flex-1">
        <Button variant="secondary" onClick={() => setSelected(new Set())}>
          ล้าง
        </Button>
        <Button
          onClick={() => {
            onApply([...selected]);
            onClose();
          }}
        >
          {selected.size > 0 ? `ใช้ตัวกรอง (${selected.size})` : 'ใช้ตัวกรอง'}
        </Button>
      </div>
    </Dialog>
  );
}

type QueryState = { isPending: boolean; isError: boolean; refetch: () => unknown };

function LoadState({ query, what }: { query: QueryState; what: string }) {
  if (query.isError) {
    return (
      <div className="p-4">
        <ErrorState
          description={`ไม่สามารถดึงรายการ${what}ได้ กรุณาลองใหม่อีกครั้ง`}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }
  if (query.isPending) {
    return (
      <div className="p-4">
        <Loading>
          <ListCardSkeleton rows={4} />
        </Loading>
      </div>
    );
  }
  return null;
}
