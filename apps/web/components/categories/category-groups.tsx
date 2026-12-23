'use client';

import type { CostType, TransactionType } from '@expense/shared';
import type { ReactNode } from 'react';
import { ErrorState } from '@/components/common/error-state';
import { ListCard } from '@/components/ui/list-row';
import { ListCardSkeleton, Loading } from '@/components/ui/skeleton';
import { COST_TYPE_OPTIONS } from '@/lib/labels';

/** หมวดของผู้ใช้หรือหมวดตั้งต้น (หมวดตั้งต้นไม่มี isProtected) */
export type GroupedCategory = {
  id: string;
  name: string;
  type: TransactionType;
  costType: CostType | null;
};

type CategoryGroupsProps<Item extends GroupedCategory> = {
  query: { data?: Item[]; isError: boolean; refetch: () => unknown };
  type: TransactionType;
  /** เช่น "ไม่สามารถดึงรายการหมวดได้ กรุณาลองใหม่อีกครั้ง" */
  errorDescription: string;
  /** หน้าหมวดของผู้ใช้มีหัว "รายรับ" / หน้าหมวดตั้งต้นไม่มี (Stitch) */
  incomeHeading: boolean;
  renderRow: (item: Item) => ReactNode;
  /** ประเภทนี้ไม่มีหมวดเลย */
  empty?: ReactNode;
};

/**
 * หมวดแยกกลุ่ม คงที่ / ผันแปร / รายรับ พร้อม loading และ error
 * ใช้ในหน้าหมวด (Stitch Categories) และหน้าหมวดตั้งต้น (Stitch Admin Default Categories)
 */
export function CategoryGroups<Item extends GroupedCategory>({
  query,
  type,
  errorDescription,
  incomeHeading,
  renderRow,
  empty,
}: CategoryGroupsProps<Item>) {
  if (query.data) {
    const groups = groupsOf(query.data, type, incomeHeading);
    if (groups.length === 0) return empty ?? null;
    return groups.map((group) => (
      <section key={group.key} aria-label={group.label} className="flex flex-col gap-2">
        {group.title && <GroupHeading>{group.title}</GroupHeading>}
        <ListCard>{group.items.map(renderRow)}</ListCard>
      </section>
    ));
  }
  if (query.isError) {
    // การ์ดเดียวกลางพื้นที่ที่เหลือ (Stitch — Error)
    return (
      <div className="flex flex-1 flex-col justify-center py-6">
        <ErrorState description={errorDescription} onRetry={() => void query.refetch()} />
      </div>
    );
  }
  // Stitch — Loading: หัวกลุ่มแสดงจริง เฉพาะแถวเป็น skeleton
  const headings =
    type === 'EXPENSE'
      ? COST_TYPE_OPTIONS.map(({ label }) => label)
      : [incomeHeading ? 'รายรับ' : null];
  return (
    <Loading className="flex flex-col gap-4">
      {headings.map((heading, index) => (
        <section key={heading ?? 'income'} className="flex flex-col gap-2">
          {heading && <GroupHeading>{heading}</GroupHeading>}
          <ListCardSkeleton rows={index === 0 ? 4 : 5} />
        </section>
      ))}
    </Loading>
  );
}

/** Stitch: หัวกลุ่ม Kanit 600 16 / 22 `px 4` ห่างการ์ด 8 */
const GroupHeading = ({ children }: { children: string }) => (
  <h2 className="px-1 font-heading text-title font-semibold">{children}</h2>
);

function groupsOf<Item extends GroupedCategory>(
  items: Item[],
  type: TransactionType,
  incomeHeading: boolean,
) {
  const ofType = items.filter((item) => item.type === type);
  if (type === 'INCOME') {
    // หน้าหมวดของผู้ใช้ไม่ว่างเพราะทุกคนมี "ไม่ระบุหมวด" รายรับที่ลบไม่ได้ / หน้าหมวดตั้งต้นว่างได้ (แสดง empty)
    if (ofType.length === 0) return [];
    return [
      { key: 'INCOME', label: 'รายรับ', title: incomeHeading ? 'รายรับ' : null, items: ofType },
    ];
  }
  return COST_TYPE_OPTIONS.map(({ value, label }) => ({
    key: value,
    label,
    title: label,
    items: ofType.filter((item) => item.costType === value),
  })).filter((group) => group.items.length > 0);
}
