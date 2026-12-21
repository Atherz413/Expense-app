'use client';

import { type CategoryBreakdown, formatMoney } from '@expense/shared';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import { useCategoryBreakdown } from '@/lib/api/dashboard';
import { monthHistoryHref } from '@/lib/history-path';
import { toSatang } from '@/lib/spending-status';
import { WidgetCard, WidgetEmpty, WidgetError } from './widget-card';

type Row = { key: string; name: string; amount: string; categoryIds: string[] };

/** ทุกแถวรวมกันเท่ากับรายจ่ายทั้งเดือน (5 อันดับ + หมวดอื่น) */
function toRows({ top, others }: CategoryBreakdown): Row[] {
  const rows = top.map(({ category, amount }) => ({
    key: category.id,
    name: category.name,
    amount,
    categoryIds: [category.id],
  }));
  if (others) {
    rows.push({
      key: 'others',
      name: `หมวดอื่น (${others.categoryIds.length} หมวด)`,
      amount: others.amount,
      categoryIds: others.categoryIds,
    });
  }
  return rows;
}

/** ความยาวหลอด = ยอดของแถว ÷ รายจ่ายรวมของเดือน คิดเป็นสตางค์ (spec v2.39) เช่น 2,800 ÷ 8,450 = 33.14% */
export function shareOf(amount: string, total: bigint): number {
  if (total <= 0n) return 0;
  return Number((toSatang(amount) * 10_000n) / total) / 100;
}

/**
 * B รายจ่ายแยกหมวด (design-system 8.3 #3): ชื่อ Plex 14 ยอด Kanit 14 หลอดสูง 8 ใต้แถว
 * แตะแล้วไปหน้าประวัติที่กรองหมวดและเดือนนั้น (SRS FR-71)
 */
export function CategoryWidget({ month, className }: { month: string; className?: string }) {
  const breakdown = useCategoryBreakdown(month);
  if (breakdown.isPending) {
    return (
      <WidgetCard title="รายจ่ายแยกหมวด" loading className={className}>
        <div className="flex flex-col gap-3">
          {['w-16', 'w-20', 'w-16', 'w-14', 'w-20', 'w-12'].map((width, index) => (
            <div key={index} className="flex flex-col gap-1">
              <div className="flex justify-between">
                <Skeleton className={width} />
                <Skeleton className="w-20" />
              </div>
              <Skeleton className="h-2" />
            </div>
          ))}
        </div>
      </WidgetCard>
    );
  }
  if (!breakdown.data) {
    return (
      <WidgetCard title="รายจ่ายแยกหมวด" className={className}>
        <WidgetError what="รายจ่ายแยกหมวด" onRetry={() => void breakdown.refetch()} />
      </WidgetCard>
    );
  }
  const rows = toRows(breakdown.data);
  const total = rows.reduce((sum, row) => sum + toSatang(row.amount), 0n);
  return (
    <WidgetCard title="รายจ่ายแยกหมวด" className={className}>
      {rows.length === 0 ? (
        <WidgetEmpty>ยังไม่มีรายจ่ายเดือนนี้</WidgetEmpty>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => (
            <li key={row.key}>
              <Link
                href={monthHistoryHref(month, { type: 'EXPENSE', categoryIds: row.categoryIds })}
                className="flex flex-col gap-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:bg-accent"
              >
                <span className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 break-words">{row.name}</span>
                  <span className="shrink-0 font-heading font-semibold tabular-nums">
                    {formatMoney(row.amount)}
                  </span>
                </span>
                <ShareBar percent={shareOf(row.amount, total)} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </WidgetCard>
  );
}

/** หลอดสูง 8 พื้น neutral ขอบ 1 px กรมท่า เนื้อ blue-600 ไม่มีมุมมน */
function ShareBar({ percent }: { percent: number }) {
  return (
    <span aria-hidden className="block h-2 w-full overflow-hidden border border-ink bg-neutral">
      <span className="block h-full bg-primary" style={{ width: `${percent}%` }} />
    </span>
  );
}
