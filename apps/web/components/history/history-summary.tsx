'use client';

import type { TransactionSummary } from '@expense/shared';
import { ExpenseText, IncomeText, NetText } from '@/components/common/money-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

const CELL = 'flex min-w-0 flex-col gap-1';
const DIVIDED = 'border-l border-border pl-2';

/**
 * ยอดรวมของทุกรายการที่ตรงตัวกรอง (spec ข้อ 10 F3) การ์ด p 12 ระยะ 8 ยอด Kanit 14 (design-system 8.1 #6)
 * ยอดยาวมาก (≥ ฿1,000,000.00) ลดเป็น 12 px ไม่ให้ตัดบรรทัดกลางตัวเลข
 */
export function HistorySummary({
  summary,
  onRetry,
}: {
  summary: TransactionSummary | undefined;
  /** มีค่า = โหลดยอดรวมไม่สำเร็จ */
  onRetry?: () => void;
}) {
  if (onRetry) {
    // Stitch ไม่มี frame ยอดรวมโหลดไม่สำเร็จแต่รายการโหลดได้ — การ์ดเล็กในที่เดิม (spec 11.1 ทุกส่วนมี error state / ผู้ใช้รับ 22 Dec 2026)
    return (
      <Card role="alert" className="flex items-center justify-between gap-3 p-3">
        <p className="text-sm">โหลดยอดรวมไม่สำเร็จ</p>
        <Button variant="secondary" onClick={onRetry}>
          ลองใหม่
        </Button>
      </Card>
    );
  }
  if (!summary) return <HistorySummarySkeleton />;
  const cells = [
    { label: 'รายรับ', amount: summary.income, Text: IncomeText },
    { label: 'รายจ่าย', amount: summary.expense, Text: ExpenseText },
    { label: 'สุทธิ', amount: summary.net, Text: NetText },
  ];
  return (
    <Card role="region" aria-label="ยอดรวมตามตัวกรอง" className="grid grid-cols-3 gap-2 p-3">
      {cells.map(({ label, amount, Text }, index) => (
        <div key={label} className={cn(CELL, index > 0 && DIVIDED)}>
          <p className="text-xs text-ink-secondary">{label}</p>
          <Text
            amount={amount}
            className={cn(
              'font-heading font-semibold',
              amount.replace('-', '').length > 10 ? 'text-xs' : 'text-sm',
            )}
          />
        </div>
      ))}
    </Card>
  );
}

export const HistorySummarySkeleton = () => (
  <Loading>
    <Card className="grid grid-cols-3 gap-2 p-3">
      {[0, 1, 2].map((column) => (
        <div key={column} className={cn(CELL, column > 0 && DIVIDED)}>
          <Skeleton className="h-3 w-10" />
          <Skeleton className="h-5 w-20" />
        </div>
      ))}
    </Card>
  </Loading>
);
