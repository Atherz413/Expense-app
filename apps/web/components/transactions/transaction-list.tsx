'use client';

import { formatDate, type Transaction } from '@expense/shared';
import { Receipt, SearchX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { ButtonLink } from '@/components/ui/button';
import { ListCard } from '@/components/ui/list-row';
import { Pagination } from '@/components/ui/pagination';
import { ListCardSkeleton, Loading, Skeleton } from '@/components/ui/skeleton';
import { useTransactions } from '@/lib/api/transactions';
import {
  hasNarrowingFilter,
  type HistoryFilters,
  historyHref,
  toApiParams,
  transactionHref,
} from '@/lib/history-path';
import { DeleteTransactionDialog } from './delete-transaction-dialog';
import { TransactionRow } from './transaction-row';

/** รายการที่ตรงตัวกรอง ใหม่ไปเก่า แบ่งหน้า (spec ข้อ 10 F3) */
export function TransactionList({ filters, page }: { filters: HistoryFilters; page: number }) {
  const router = useRouter();
  const transactions = useTransactions({ ...toApiParams(filters), page });
  const [deleting, setDeleting] = useState<Transaction | null>(null);

  const { data: items = [], total = 0, totalPages = 0 } = transactions.data ?? {};
  // เช่น เพิ่งลบรายการสุดท้ายของหน้านี้
  const isPastLastPage = total > 0 && items.length === 0;
  // รอผลล่าสุดก่อน ค่าที่จำไว้อาจเก่า หน้านี้อาจมีรายการแล้ว
  const shouldLeave = isPastLastPage && !transactions.isFetching;
  useEffect(() => {
    if (shouldLeave) router.replace(historyHref(filters, totalPages));
  }, [shouldLeave, router, filters, totalPages]);

  if (transactions.isPending || isPastLastPage) return <TransactionListSkeleton />;
  if (!transactions.data) {
    return (
      <ErrorState
        description="ไม่สามารถดึงรายการได้ กรุณาลองใหม่อีกครั้ง"
        onRetry={() => void transactions.refetch()}
      />
    );
  }

  return (
    <>
      {items.length === 0 ? (
        hasNarrowingFilter(filters) ? (
          <EmptyState
            icon={SearchX}
            title="ไม่พบรายการที่ตรงกับตัวกรอง"
            description="ลองเปลี่ยนหรือล้างตัวกรอง"
            action={
              <ButtonLink variant="secondary" href={historyHref()}>
                ล้างตัวกรอง
              </ButtonLink>
            }
          />
        ) : (
          <EmptyState
            icon={Receipt}
            title="ยังไม่มีรายการในช่วงนี้"
            description="เพิ่มรายรับหรือรายจ่ายได้เลย"
            action={<ButtonLink href="/record?from=history">บันทึกรายการ</ButtonLink>}
          />
        )
      ) : (
        groupByDate(items).map(([date, group]) => (
          <section key={date} aria-label={formatDate(date)}>
            <h2 className="mb-1.5 text-[13px] text-ink-secondary tabular-nums">
              {formatDate(date)}
            </h2>
            <ListCard>
              {group.map((transaction) => (
                <TransactionRow
                  key={transaction.id}
                  transaction={transaction}
                  onEdit={() => router.push(transactionHref(transaction.id))}
                  onDelete={() => setDeleting(transaction)}
                />
              ))}
            </ListCard>
          </section>
        ))
      )}
      <Pagination
        page={page}
        totalPages={totalPages}
        hrefOf={(target) => historyHref(filters, target)}
      />
      {deleting && (
        <DeleteTransactionDialog transaction={deleting} onClose={() => setDeleting(null)} />
      )}
    </>
  );
}

const TransactionListSkeleton = () => (
  <Loading className="flex flex-col gap-6">
    {[3, 2].map((rows) => (
      <div key={rows}>
        <Skeleton className="mb-2 h-3 w-20" />
        <ListCardSkeleton rows={rows} detailed />
      </div>
    ))}
  </Loading>
);

/** api เรียงตามวันมาแล้ว Map คงลำดับนั้นไว้ */
function groupByDate(items: Transaction[]): [string, Transaction[]][] {
  const groups = new Map<string, Transaction[]>();
  for (const item of items) groups.set(item.date, [...(groups.get(item.date) ?? []), item]);
  return [...groups];
}
