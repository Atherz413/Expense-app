'use client';

import { monthRange, type Transaction } from '@expense/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DeleteTransactionDialog } from '@/components/transactions/delete-transaction-dialog';
import { TransactionRow } from '@/components/transactions/transaction-row';
import { useTransactions } from '@/lib/api/transactions';
import { monthHistoryHref, transactionHref } from '@/lib/history-path';
import { WidgetCard, WidgetEmpty, WidgetError, WidgetRowsSkeleton } from './widget-card';

export const RECENT_COUNT = 5;

/** E รายการล่าสุด 5 รายการของเดือนที่เลือก + "ดูทั้งหมด" ไปหน้าประวัติที่กรองเดือนนั้น (spec v2.26) */
export function RecentWidget({ month }: { month: string }) {
  const router = useRouter();
  const recent = useTransactions({ ...monthRange(month), page: 1, limit: RECENT_COUNT });
  const [deleting, setDeleting] = useState<Transaction | null>(null);

  return (
    <WidgetCard title="รายการล่าสุด" viewAllHref={monthHistoryHref(month)}>
      {recent.isPending ? (
        <WidgetRowsSkeleton rows={RECENT_COUNT} />
      ) : !recent.data ? (
        <WidgetError onRetry={() => void recent.refetch()} />
      ) : recent.data.data.length === 0 ? (
        <WidgetEmpty>ยังไม่มีรายการเดือนนี้</WidgetEmpty>
      ) : (
        <ul className="-mx-4 divide-y divide-border border-t border-border">
          {recent.data.data.map((transaction) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              onEdit={() => router.push(transactionHref(transaction.id))}
              onDelete={() => setDeleting(transaction)}
            />
          ))}
        </ul>
      )}
      {deleting && (
        <DeleteTransactionDialog transaction={deleting} onClose={() => setDeleting(null)} />
      )}
    </WidgetCard>
  );
}
