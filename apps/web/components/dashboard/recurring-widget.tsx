'use client';

import { formatDate, formatMoney, type OccurrenceRow, WIDGET_ROW_LIMIT } from '@expense/shared';
import { useState } from 'react';
import { NotChargedDialog } from '@/components/recurring/not-charged-dialog';
import { RoundBadge } from '@/components/recurring/recurring-badges';
import { Button } from '@/components/ui/button';
import { ListRow, RowText } from '@/components/ui/list-row';
import { Skeleton } from '@/components/ui/skeleton';
import { useRecurringOverview } from '@/lib/api/dashboard';
import { RECURRING_PATH } from '@/lib/nav-items';
import { recurringItemHref } from '@/lib/recurring-path';
import { cn } from '@/lib/utils';
import { WidgetCard, WidgetEmpty, WidgetError } from './widget-card';

type GroupKey = 'overdue' | 'dueSoon' | 'recentAuto';

/** บรรทัดรองและของท้ายแถวต่างกันตามกลุ่ม (spec v2.39) */
const GROUPS: {
  key: GroupKey;
  title: string;
  titleClass: string;
  detail: (row: OccurrenceRow) => string;
}[] = [
  {
    key: 'overdue',
    title: 'เลยกำหนด',
    titleClass: 'text-danger-strong',
    detail: (row) => `${formatMoney(row.amount)} · ${formatDate(row.dueDate)}`,
  },
  {
    key: 'dueSoon',
    title: 'ครบกำหนดใน 7 วัน',
    titleClass: 'text-ink-secondary',
    detail: (row) => formatDate(row.dueDate),
  },
  {
    // ท้ายแถวเป็นปุ่ม "ไม่ได้ตัด" ไม่มีป้ายสถานะ (Stitch, spec v2.39)
    key: 'recentAuto',
    title: 'ระบบลงให้ล่าสุด',
    titleClass: 'text-ink-secondary',
    detail: (row) => formatMoney(row.amount),
  },
];

/**
 * C รายการประจำ: สถานะปัจจุบันเสมอ ไม่ขึ้นกับเดือนที่เลือก / ว่างทั้ง 3 กลุ่ม → empty ไม่ซ่อน
 * หัวกลุ่ม Kanit 12 คั่นด้วยเส้นบน (design-system 8.3 #4)
 */
export function RecurringWidget({ className }: { className?: string }) {
  const overview = useRecurringOverview();
  const [notCharged, setNotCharged] = useState<OccurrenceRow | null>(null);
  const data = overview.data;
  if (overview.isPending) {
    return (
      <WidgetCard title="รายการประจำ" loading className={className}>
        {[0, 1, 2].map((group) => (
          <div
            key={group}
            className="flex items-center justify-between border-t border-border pt-2"
          >
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className="h-7 w-24" />
          </div>
        ))}
      </WidgetCard>
    );
  }
  const hasMore = data && GROUPS.some(({ key }) => data[key].total > WIDGET_ROW_LIMIT);
  const isEmpty = data && GROUPS.every(({ key }) => data[key].total === 0);
  return (
    <WidgetCard
      title="รายการประจำ"
      viewAllHref={hasMore ? RECURRING_PATH : undefined}
      className={className}
    >
      {!data ? (
        <WidgetError what="รายการประจำ" onRetry={() => void overview.refetch()} />
      ) : isEmpty ? (
        <WidgetEmpty>ไม่มีรายการประจำที่ต้องดู</WidgetEmpty>
      ) : (
        GROUPS.filter(({ key }) => data[key].total > 0).map((group, index) => (
          <section
            key={group.key}
            aria-label={group.title}
            className={cn('flex flex-col border-t border-border', index === 0 ? 'pt-1' : 'pt-2')}
          >
            <h3 className={cn('font-heading text-xs font-medium', group.titleClass)}>
              {group.title}
            </h3>
            <ul className="divide-y divide-border">
              {data[group.key].items.map((row) => {
                const isUndoable = group.key === 'recentAuto';
                return (
                  <ListRow
                    key={row.id}
                    variant="widget"
                    href={recurringItemHref(row.recurringItemId)}
                    menu={
                      isUndoable && (
                        <Button variant="small" onClick={() => setNotCharged(row)}>
                          ไม่ได้ตัด
                        </Button>
                      )
                    }
                  >
                    <RowText title={row.name} detail={group.detail(row)} />
                    {!isUndoable && <RoundBadge status={row.status} />}
                  </ListRow>
                );
              })}
            </ul>
          </section>
        ))
      )}
      {notCharged && (
        <NotChargedDialog
          name={notCharged.name}
          round={notCharged}
          onClose={() => setNotCharged(null)}
        />
      )}
    </WidgetCard>
  );
}
