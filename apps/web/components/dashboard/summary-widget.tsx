'use client';

import { formatMoney } from '@expense/shared';
import { ExpenseText, IncomeText, NetText } from '@/components/history/money-text';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { useMonthSummary } from '@/lib/api/dashboard';
import { WidgetCard, WidgetError } from './widget-card';

/** A สรุปเดือน: คงเหลือ = รายรับ − รายจ่ายของเดือน ไม่ใช่ยอดเงินในบัญชี (SRS FR-71) / ไม่มีรายการ = ฿0.00 */
export function SummaryWidget({ month }: { month: string }) {
  const summary = useMonthSummary(month);
  return (
    <WidgetCard title="สรุปเดือน">
      {summary.isPending ? (
        <Loading className="flex flex-col gap-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="w-full" />
          <Skeleton className="w-full" />
        </Loading>
      ) : !summary.data ? (
        <WidgetError onRetry={() => void summary.refetch()} />
      ) : (
        <div className="flex flex-col gap-3">
          <div>
            <p className="text-[13px] text-ink-secondary">คงเหลือ</p>
            {/* design-system 2.2 #9 ยอดเงินใหญ่ Kanit 600 28 px */}
            <NetText
              amount={summary.data.balance}
              className="font-heading text-[28px] leading-tight font-semibold"
            />
          </div>
          <dl className="grid grid-cols-2 gap-3 border-t border-border pt-3">
            <Figure label="รายรับ">
              <IncomeText amount={summary.data.income} />
            </Figure>
            <Figure label="รายจ่าย">
              <ExpenseText amount={summary.data.expense} />
            </Figure>
            <Figure label="คงที่">{formatMoney(summary.data.fixedExpense)}</Figure>
            <Figure label="ผันแปร">{formatMoney(summary.data.flexibleExpense)}</Figure>
          </dl>
        </div>
      )}
    </WidgetCard>
  );
}

function Figure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-ink-secondary">{label}</dt>
      <dd className="font-semibold break-all tabular-nums">{children}</dd>
    </div>
  );
}
