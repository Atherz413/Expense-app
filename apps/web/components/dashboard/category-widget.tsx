'use client';

import { formatMoney } from '@expense/shared';
import { ListRow } from '@/components/ui/list-row';
import { useCategoryBreakdown } from '@/lib/api/dashboard';
import { monthHistoryHref } from '@/lib/history-path';
import { WidgetCard, WidgetEmpty, WidgetError, WidgetRowsSkeleton } from './widget-card';

/** B รายจ่ายแยกหมวด: แตะแล้วไปหน้าประวัติที่กรองหมวดและเดือนนั้น (SRS FR-71, spec v2.38) */
export function CategoryWidget({ month }: { month: string }) {
  const breakdown = useCategoryBreakdown(month);
  const hrefOf = (categoryIds: string[]) =>
    monthHistoryHref(month, { type: 'EXPENSE', categoryIds });

  return (
    <WidgetCard title="รายจ่ายแยกหมวด">
      {breakdown.isPending ? (
        <WidgetRowsSkeleton rows={5} />
      ) : !breakdown.data ? (
        <WidgetError onRetry={() => void breakdown.refetch()} />
      ) : breakdown.data.top.length === 0 ? (
        <WidgetEmpty>ยังไม่มีรายจ่ายเดือนนี้</WidgetEmpty>
      ) : (
        <ul className="-mx-4 divide-y divide-border border-t border-border">
          {breakdown.data.top.map(({ category, amount }) => (
            <AmountRow
              key={category.id}
              href={hrefOf([category.id])}
              name={category.name}
              amount={amount}
            />
          ))}
          {breakdown.data.others && (
            <AmountRow
              href={hrefOf(breakdown.data.others.categoryIds)}
              name={`หมวดอื่น (${breakdown.data.others.categoryIds.length} หมวด)`}
              amount={breakdown.data.others.amount}
            />
          )}
        </ul>
      )}
    </WidgetCard>
  );
}

function AmountRow({ href, name, amount }: { href: string; name: string; amount: string }) {
  return (
    <ListRow href={href}>
      <span className="min-w-0 flex-1 font-semibold break-words">{name}</span>
      <span className="shrink-0 pr-3 font-semibold tabular-nums">{formatMoney(amount)}</span>
    </ListRow>
  );
}
