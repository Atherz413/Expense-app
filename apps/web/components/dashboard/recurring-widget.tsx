'use client';

import { formatDate, formatMoney, type OccurrenceRow, WIDGET_ROW_LIMIT } from '@expense/shared';
import { ListRow } from '@/components/ui/list-row';
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import { useRecurringOverview } from '@/lib/api/dashboard';
import { RECURRING_PATH } from '@/lib/nav-items';
import { WidgetCard, WidgetEmpty, WidgetError, WidgetRowsSkeleton } from './widget-card';

const GROUPS = [
  { key: 'overdue', title: 'เลยกำหนด' },
  { key: 'dueSoon', title: 'ครบกำหนดใน 7 วัน' },
  { key: 'recentAuto', title: 'ระบบลงให้ล่าสุด' },
] as const;

const BADGE: Record<OccurrenceRow['status'], { tone: StatusTone; label: string }> = {
  UPCOMING: { tone: 'info', label: 'รอครบกำหนด' },
  PAID: { tone: 'success', label: 'จ่ายแล้ว' },
  OVERDUE: { tone: 'danger', label: 'เลยกำหนด' },
  SKIPPED: { tone: 'neutral', label: 'ข้ามแล้ว' },
};

/**
 * C รายการประจำ: สถานะปัจจุบันเสมอ ไม่ขึ้นกับเดือนที่เลือก / ว่างทั้ง 3 กลุ่ม → empty ไม่ซ่อน
 * ปุ่ม "ไม่ได้ตัด" มาใน Phase 4 พร้อมหน้ารายการประจำ (spec v2.38)
 */
export function RecurringWidget() {
  const overview = useRecurringOverview();
  const data = overview.data;
  const hasMore = data && GROUPS.some(({ key }) => data[key].total > WIDGET_ROW_LIMIT);
  const isEmpty = data && GROUPS.every(({ key }) => data[key].total === 0);

  return (
    <WidgetCard title="รายการประจำ" viewAllHref={hasMore ? RECURRING_PATH : undefined}>
      {overview.isPending ? (
        <WidgetRowsSkeleton rows={3} />
      ) : !data ? (
        <WidgetError onRetry={() => void overview.refetch()} />
      ) : isEmpty ? (
        <WidgetEmpty>ไม่มีรายการประจำที่ต้องดู</WidgetEmpty>
      ) : (
        GROUPS.filter(({ key }) => data[key].total > 0).map(({ key, title }) => (
          <section key={key} aria-label={title}>
            <h3 className="text-[13px] font-semibold text-ink-secondary">{title}</h3>
            <ul className="-mx-4 divide-y divide-border">
              {data[key].items.map((row) => (
                <ListRow key={row.id} href={RECURRING_PATH}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{row.name}</span>
                    <span className="block text-sm text-ink-secondary tabular-nums">
                      {formatMoney(row.amount)} · {formatDate(row.dueDate)}
                    </span>
                  </span>
                  <span className="pr-3">
                    <StatusBadge tone={BADGE[row.status].tone}>
                      {BADGE[row.status].label}
                    </StatusBadge>
                  </span>
                </ListRow>
              ))}
            </ul>
          </section>
        ))
      )}
    </WidgetCard>
  );
}
