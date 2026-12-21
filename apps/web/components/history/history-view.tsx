'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { TransactionList } from '@/components/transactions/transaction-list';
import { type HistoryFilters, historyHref } from '@/lib/history-path';
import { HistoryFilterBar } from './history-filter-bar';
import { HistorySummary } from './history-summary';

/** ตัวกรอง → ยอดรวม → รายการ (design-system ข้อ 4.1 #4) / ตัวกรองอยู่ใน URL ทั้งหมด */
export function HistoryView({ filters, page }: { filters: HistoryFilters; page: number }) {
  const router = useRouter();
  // replace ไม่ใช่ push: พิมพ์ค้นหาทีละตัวไม่ควรเพิ่มประวัติให้กดย้อนกลับทีละตัว / กลับไปหน้า 1 เสมอ
  const change = useCallback(
    (next: HistoryFilters) => router.replace(historyHref(next), { scroll: false }),
    [router],
  );
  return (
    <>
      <HistoryFilterBar filters={filters} onChange={change} />
      <HistorySummary filters={filters} />
      <div className="flex flex-col gap-6">
        <TransactionList filters={filters} page={page} />
      </div>
    </>
  );
}
