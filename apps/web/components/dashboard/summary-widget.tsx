'use client';

import { formatMoney } from '@expense/shared';
import type { ReactNode } from 'react';
import { ExpenseText, IncomeText, NetText } from '@/components/history/money-text';
import { Skeleton } from '@/components/ui/skeleton';
import { useMonthSummary } from '@/lib/api/dashboard';
import { cn } from '@/lib/utils';
import { WidgetCard, WidgetError } from './widget-card';

const ROW = 'grid grid-cols-2 gap-3 border-t border-border pt-2';
const RIGHT = 'border-l border-border pl-3';
const LABEL = 'text-xs text-ink-secondary';

/**
 * A สรุปเดือน (design-system 8.3 #2): คงเหลือ Kanit 28 / รายรับ-รายจ่าย Kanit 16 / คงที่-ผันแปร ป้ายซ้ายยอดขวา Kanit 14
 * คงเหลือ = รายรับ − รายจ่ายของเดือน ไม่ใช่ยอดเงินในบัญชี (SRS FR-71) / ไม่มีรายการ = ฿0.00
 */
export function SummaryWidget({ month, className }: { month: string; className?: string }) {
  const summary = useMonthSummary(month);
  if (summary.isPending) return <SummarySkeleton className={className} />;
  return (
    <WidgetCard title="สรุปเดือน" className={className}>
      {!summary.data ? (
        <WidgetError what="สรุปเดือน" onRetry={() => void summary.refetch()} />
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <span className={LABEL}>คงเหลือ</span>
            <NetText
              amount={summary.data.balance}
              className="font-heading text-display font-bold"
            />
          </div>
          <div className={ROW}>
            <Stacked label="รายรับ">
              <IncomeText amount={summary.data.income} />
            </Stacked>
            <Stacked label="รายจ่าย" className={RIGHT}>
              <ExpenseText amount={summary.data.expense} />
            </Stacked>
          </div>
          <div className={ROW}>
            <Inline label="คงที่" amount={summary.data.fixedExpense} />
            <Inline label="ผันแปร" amount={summary.data.flexibleExpense} className={RIGHT} />
          </div>
        </>
      )}
    </WidgetCard>
  );
}

function Stacked({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1', className)}>
      <span className={LABEL}>{label}</span>
      <span className="font-heading text-title font-semibold">{children}</span>
    </div>
  );
}

function Inline({
  label,
  amount,
  className,
}: {
  label: string;
  amount: string;
  className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 items-center justify-between gap-1', className)}>
      <span className={LABEL}>{label}</span>
      <span className="font-heading text-sm font-semibold whitespace-nowrap tabular-nums">
        {formatMoney(amount)}
      </span>
    </div>
  );
}

/** ทรงเดียวกับของจริง (Stitch Dashboard — Loading) */
function SummarySkeleton({ className }: { className?: string }) {
  return (
    <WidgetCard title="สรุปเดือน" loading className={className}>
      <div className="flex flex-col gap-1">
        <Skeleton className="h-3 w-14" />
        <Skeleton className="h-7 w-40" />
      </div>
      <div className={ROW}>
        <div className="flex flex-col gap-1">
          <Skeleton className="h-3 w-12" />
          <Skeleton className="h-5 w-24" />
        </div>
        <div className={cn('flex flex-col gap-1', RIGHT)}>
          <Skeleton className="h-3 w-14" />
          <Skeleton className="h-5 w-24" />
        </div>
      </div>
      <div className={ROW}>
        <div className="flex items-center justify-between">
          <Skeleton className="h-3 w-10" />
          <Skeleton className="w-16" />
        </div>
        <div className={cn('flex items-center justify-between', RIGHT)}>
          <Skeleton className="h-3 w-12" />
          <Skeleton className="w-16" />
        </div>
      </div>
    </WidgetCard>
  );
}
