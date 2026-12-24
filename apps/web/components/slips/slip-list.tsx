'use client';

import { formatMoney, type Receipt } from '@expense/shared';
import { ReceiptText } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { useIsOpen } from '@/components/forms/use-is-open';
import { Card } from '@/components/ui/card';
import { ListCard, ListRow, RowText } from '@/components/ui/list-row';
import { Pagination } from '@/components/ui/pagination';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { useReceipts } from '@/lib/api/receipts';
import { slipListHref, slipRowHref } from '@/lib/slip-path';
import { cn } from '@/lib/utils';
import { SlipBadge } from './slip-badge';
import { uploadDate } from './upload-date';
import { useSlipUpload } from './use-slip-upload';

/** ปุ่มสแกน + สลิปใหม่ไปเก่า (spec ข้อ 10 F1) */
export function SlipList({ page }: { page: number }) {
  const router = useRouter();
  const isOpen = useIsOpen();
  const { scanButton, uploadParts } = useSlipUpload(() => {
    // ใบใหม่อยู่หน้า 1
    if (isOpen.current && page > 1) router.replace(slipListHref(1));
  });
  return (
    <>
      {uploadParts}
      <SlipListContent page={page} scanButton={scanButton} />
    </>
  );
}

function SlipListContent({ page, scanButton }: { page: number; scanButton: ReactNode }) {
  const router = useRouter();
  const receipts = useReceipts(page);
  const { data: items = [], total = 0, totalPages = 0 } = receipts.data ?? {};

  // เช่น เพิ่งลบสลิปสุดท้ายของหน้านี้ / รอผลล่าสุดก่อน ค่าที่จำไว้อาจเก่า
  const isPastLastPage = total > 0 && items.length === 0;
  const shouldLeave = isPastLastPage && !receipts.isFetching;
  useEffect(() => {
    if (shouldLeave) router.replace(slipListHref(totalPages));
  }, [shouldLeave, router, totalPages]);

  if (receipts.data && total === 0) {
    return (
      <EmptyState
        icon={ReceiptText}
        title="ยังไม่มีสลิป"
        description="สแกนสลิปเพื่อให้ AI กรอกรายการให้"
        action={scanButton}
      />
    );
  }
  return (
    <>
      {scanButton}
      {receipts.isPending || isPastLastPage ? (
        <SlipListSkeleton />
      ) : !receipts.data ? (
        <div className="flex flex-1 flex-col justify-center py-6">
          <ErrorState
            description="ไม่สามารถดึงรายการสลิปได้ กรุณาลองใหม่อีกครั้ง"
            onRetry={() => void receipts.refetch()}
          />
        </div>
      ) : (
        <>
          <ListCard>
            {items.map((receipt) => (
              <SlipRow key={receipt.id} receipt={receipt} />
            ))}
          </ListCard>
          <Pagination page={page} totalPages={totalPages} hrefOf={slipListHref} />
        </>
      )}
    </>
  );
}

/** design-system 8.7 #2 #3 */
const SlipRow = ({ receipt }: { receipt: Receipt }) => (
  <ListRow href={slipRowHref(receipt)}>
    <span
      aria-hidden
      className="flex size-6 shrink-0 items-center justify-center rounded-md border-2 border-ink bg-paper"
    >
      <ReceiptText className="size-4 shrink-0" strokeWidth={2} />
    </span>
    <span className="flex min-w-0 flex-1 tabular-nums">
      <RowText
        title={receipt.amount ? formatMoney(receipt.amount) : '—'}
        detail={uploadDate(receipt)}
      />
    </span>
    <SlipBadge status={receipt.status} />
  </ListRow>
);

const SKELETON_WIDTHS = [
  { amount: 'w-20', badge: 'w-20' },
  { amount: 'w-16', badge: 'w-16' },
  { amount: 'w-24', badge: 'w-16' },
  { amount: 'w-14', badge: 'w-24' },
  { amount: 'w-20', badge: 'w-20' },
];

const SlipListSkeleton = () => (
  <Loading>
    <Card className="divide-y divide-border p-0">
      {SKELETON_WIDTHS.map(({ amount, badge }, index) => (
        <div key={index} className="flex items-center gap-2 p-3">
          <Skeleton className="size-6" />
          {/* สูงเท่าแถวจริง 22 + 16 หน้าจึงไม่กระโดดตอนข้อมูลมา */}
          <div className="flex h-9.5 flex-1 flex-col justify-center gap-1">
            <Skeleton className={amount} />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className={cn('h-6', badge)} />
        </div>
      ))}
    </Card>
  </Loading>
);
