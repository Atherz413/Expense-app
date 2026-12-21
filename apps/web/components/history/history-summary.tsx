'use client';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { useTransactionSummary } from '@/lib/api/transactions';
import { type HistoryFilters, toApiParams } from '@/lib/history-path';
import { ExpenseText, IncomeText, NetText } from './money-text';

/** ยอดรวมของทุกรายการที่ตรงตัวกรอง ไม่ใช่แค่หน้าที่แสดง (spec ข้อ 10 F3) */
export function HistorySummary({ filters }: { filters: HistoryFilters }) {
  const summary = useTransactionSummary(toApiParams(filters));

  if (summary.isPending) {
    return (
      <Loading>
        <Card className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((column) => (
            <div key={column} className="flex flex-col gap-2">
              <Skeleton className="h-3 w-12" />
              <Skeleton className="w-20" />
            </div>
          ))}
        </Card>
      </Loading>
    );
  }
  if (!summary.data) {
    return (
      <Card role="alert" className="flex items-center justify-between gap-3">
        <p className="text-sm">โหลดยอดรวมไม่สำเร็จ</p>
        <Button variant="secondary" onClick={() => void summary.refetch()}>
          ลองใหม่
        </Button>
      </Card>
    );
  }

  const { income, expense, net } = summary.data;
  const cells = [
    { label: 'รายรับ', value: <IncomeText amount={income} /> },
    { label: 'รายจ่าย', value: <ExpenseText amount={expense} /> },
    { label: 'สุทธิ', value: <NetText amount={net} /> },
  ];
  return (
    <Card aria-label="ยอดรวมตามตัวกรอง" role="region" className="grid grid-cols-3 gap-3">
      {cells.map(({ label, value }, index) => (
        <div key={label} className={index > 0 ? 'border-l border-border pl-3' : undefined}>
          <p className="text-[13px] text-ink-secondary">{label}</p>
          <p className="font-heading text-sm font-semibold break-all sm:text-base">{value}</p>
        </div>
      ))}
    </Card>
  );
}
