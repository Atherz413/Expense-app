'use client';

import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { TransactionList } from '@/components/transactions/transaction-list';
import { useTransactions, useTransactionSummary } from '@/lib/api/transactions';
import { type HistoryFilters, historyHref, toApiParams } from '@/lib/history-path';
import { HistoryFilterBar } from './history-filter-bar';
import { HistorySummary } from './history-summary';

/**
 * ตัวกรอง → ยอดรวม → รายการ ห่างกัน 16 (design-system 8.2 #3) / ตัวกรองอยู่ใน URL ทั้งหมด
 * การ์ดยอดรวมแสดงเฉพาะตอนมีรายการ: ว่างหรือโหลดรายการไม่สำเร็จ → ไม่แสดง (spec v2.39)
 */
export function HistoryView({ filters, page }: { filters: HistoryFilters; page: number }) {
  const router = useRouter();
  const params = toApiParams(filters);
  // key เดียวกับใน TransactionList จึงไม่ยิงซ้ำ
  const list = useTransactions({ ...params, page });
  const summary = useTransactionSummary(params);
  // replace ไม่ใช่ push: พิมพ์ค้นหาทีละตัวไม่ควรเพิ่มประวัติให้กดย้อนกลับทีละตัว / กลับไปหน้า 1 เสมอ
  const change = useCallback(
    (next: HistoryFilters) => router.replace(historyHref(next), { scroll: false }),
    [router],
  );
  const showSummary = list.isPending || (list.data?.total ?? 0) > 0;
  return (
    <>
      <HistoryFilterBar filters={filters} onChange={change} />
      {showSummary && (
        <HistorySummary
          summary={summary.data}
          onRetry={summary.isError ? () => void summary.refetch() : undefined}
        />
      )}
      <TransactionList filters={filters} page={page} />
    </>
  );
}
