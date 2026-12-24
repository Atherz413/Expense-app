'use client';

import { formatDate, monthRange, type Transaction } from '@expense/shared';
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

type TransactionListProps = {
  filters: HistoryFilters;
  page: number;
  /** ล้างผ่านหน้าแม่ ตัวกรองที่เลือกค้างไว้ (เช่น คำค้นที่ยังไม่ทันส่ง) จะได้ไม่ทับการล้าง */
  onClearFilters: () => void;
};

/** รายการที่ตรงตัวกรอง ใหม่ไปเก่า แบ่งหน้า (spec ข้อ 10 F3) */
export function TransactionList({ filters, page, onClearFilters }: TransactionListProps) {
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
    // การ์ดเดียวกลางพื้นที่ที่เหลือ ไม่มีการ์ดยอดรวม (Stitch History — Error)
    return (
      <div className="flex flex-1 flex-col justify-center py-6">
        <ErrorState
          description="ไม่สามารถดึงรายการได้ กรุณาลองใหม่อีกครั้ง"
          onRetry={() => void transactions.refetch()}
        />
      </div>
    );
  }
  const isWholeMonth =
    filters.from === monthRange(filters.from.slice(0, 7)).from &&
    filters.to === monthRange(filters.from.slice(0, 7)).to;

  return (
    <>
      {items.length === 0 ? (
        hasNarrowingFilter(filters) ? (
          <EmptyState
            icon={SearchX}
            title="ไม่พบรายการที่ตรงกับตัวกรอง"
            description="ลองเปลี่ยนช่วงวันที่หรือตัวกรอง"
            action={
              // ยังเป็นลิงก์ เปิดแท็บใหม่ได้ (onNavigate ไม่ทำงานตอนเปิดแท็บใหม่)
              <ButtonLink
                variant="secondary"
                href={historyHref()}
                onNavigate={(event) => {
                  event.preventDefault();
                  onClearFilters();
                }}
              >
                ล้างตัวกรอง
              </ButtonLink>
            }
          />
        ) : (
          // ช่วงเป็นเดือนเต็มพอดี → คำของ Stitch / ช่วงที่ตั้งเอง → "ในช่วงนี้" (spec v2.39)
          <EmptyState
            icon={Receipt}
            title={isWholeMonth ? 'ยังไม่มีรายการเดือนนี้' : 'ยังไม่มีรายการในช่วงนี้'}
            description={
              isWholeMonth ? 'เพิ่มรายรับหรือรายจ่ายแรกของเดือนนี้ได้เลย' : 'เพิ่มรายรับหรือรายจ่ายได้เลย'
            }
            action={
              <ButtonLink href="/record?from=history" className="w-full">
                บันทึกรายการ
              </ButtonLink>
            }
          />
        )
      ) : (
        // กลุ่มวันห่างกัน 12 / หัววัน Kanit 12 → การ์ด 4 (design-system 8.2 #3, 8.1 #10)
        <div className="flex flex-col gap-3">
          {groupByDate(items).map(([date, group]) => (
            <section key={date} aria-label={formatDate(date)} className="flex flex-col gap-1">
              <h2 className="px-1 font-heading text-xs font-semibold text-ink-secondary tabular-nums">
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
          ))}
        </div>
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
  <Loading className="flex flex-col gap-3">
    {[3, 2].map((rows) => (
      <div key={rows} className="flex flex-col gap-1">
        <Skeleton className="ml-1 h-4 w-20" />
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
