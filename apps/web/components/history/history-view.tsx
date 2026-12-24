'use client';

import { TransactionList } from '@/components/transactions/transaction-list';
import { useTransactions, useTransactionSummary } from '@/lib/api/transactions';
import { defaultFilters, type HistoryFilters, historyHref, toApiParams } from '@/lib/history-path';
import { useUrlFilter } from '@/lib/use-url-filter';
import { HistoryFilterBar } from './history-filter-bar';
import { HistorySummary } from './history-summary';

const toHistoryHref = (filters: HistoryFilters) => historyHref(filters);

/**
 * ตัวกรอง → ยอดรวม → รายการ ห่างกัน 16 (design-system 8.2 #3) / ตัวกรองอยู่ใน URL ทั้งหมด
 * การ์ดยอดรวมแสดงเฉพาะตอนมีรายการ: ว่างหรือโหลดรายการไม่สำเร็จ → ไม่แสดง (spec v2.39)
 */
export function HistoryView({ filters, page }: { filters: HistoryFilters; page: number }) {
  const params = toApiParams(filters);
  // key เดียวกับใน TransactionList จึงไม่ยิงซ้ำ
  const list = useTransactions({ ...params, page });
  const summary = useTransactionSummary(params);
  // ช่องค้นหา chip และ dialog ใช้ target (ค่าล่าสุดที่เลือก) / ยอดรวมและรายการใช้ filters จาก URL
  // เปลี่ยนตัวกรองแล้วกลับไปหน้า 1 เสมอ
  const [target, change] = useUrlFilter(filters, toHistoryHref);
  const showSummary = list.isPending || (list.data?.total ?? 0) > 0;
  return (
    <>
      <HistoryFilterBar filters={target} onChange={change} />
      {showSummary && (
        <HistorySummary
          summary={summary.data}
          onRetry={summary.isError ? () => void summary.refetch() : undefined}
        />
      )}
      <TransactionList
        filters={filters}
        page={page}
        onClearFilters={() => change(defaultFilters())}
      />
    </>
  );
}
