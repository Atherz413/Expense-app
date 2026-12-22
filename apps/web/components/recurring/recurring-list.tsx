'use client';

import { describeCycle, formatDate, formatMoney, type RecurringItem } from '@expense/shared';
import { Repeat } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListCard, ListRow } from '@/components/ui/list-row';
import { Pagination } from '@/components/ui/pagination';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { useRecurringItems } from '@/lib/api/recurring';
import { NEW_RECURRING_PATH, recurringItemHref, recurringListHref } from '@/lib/recurring-path';
import { cn } from '@/lib/utils';
import { ModeBadge, RoundBadge } from './recurring-badges';

/** มีบิลค้างก่อน แล้วเรียงวันครบกำหนดใกล้ไปไกล (spec ข้อ 10 F2) ลำดับมาจาก api */
export function RecurringList({ page }: { page: number }) {
  const router = useRouter();
  const recurring = useRecurringItems(page);
  const { data: items = [], total = 0, totalPages = 0 } = recurring.data ?? {};

  // เช่น เพิ่งลบรายการสุดท้ายของหน้านี้ / รอผลล่าสุดก่อน ค่าที่จำไว้อาจเก่า
  const isPastLastPage = total > 0 && items.length === 0;
  const shouldLeave = isPastLastPage && !recurring.isFetching;
  useEffect(() => {
    if (shouldLeave) router.replace(recurringListHref(totalPages));
  }, [shouldLeave, router, totalPages]);

  // Stitch: "+" เป็นตัวอักษร / กว้างเต็มทั้งในหน้าและใน empty state
  const addButton = (
    <ButtonLink href={NEW_RECURRING_PATH} className="w-full">
      <span aria-hidden className="-mr-1">
        +
      </span>
      เพิ่มรายการประจำ
    </ButtonLink>
  );

  if (recurring.data && total === 0) {
    return (
      <EmptyState
        icon={Repeat}
        title="ยังไม่มีรายการประจำ"
        description="เพิ่มค่าบริการที่ตัดทุกเดือนหรือบิลที่ต้องจ่าย"
        action={addButton}
      />
    );
  }
  return (
    <>
      {addButton}
      {recurring.isPending || isPastLastPage ? (
        <RecurringListSkeleton />
      ) : !recurring.data ? (
        <div className="flex flex-1 flex-col justify-center py-6">
          <ErrorState
            description="ไม่สามารถดึงรายการประจำได้ กรุณาลองใหม่อีกครั้ง"
            onRetry={() => void recurring.refetch()}
          />
        </div>
      ) : (
        <>
          <ListCard>
            {items.map((item) => (
              <RecurringRow key={item.id} item={item} />
            ))}
          </ListCard>
          <Pagination page={page} totalPages={totalPages} hrefOf={recurringListHref} />
        </>
      )}
    </>
  );
}

/** Stitch: 2 บรรทัดห่าง 8 / ชื่อ + ป้ายโหมด | ยอด / รอบ + วันถัดไป | ป้ายสถานะ */
const RecurringRow = ({ item }: { item: RecurringItem }) => (
  <ListRow href={recurringItemHref(item.id)}>
    <span className="flex min-w-0 flex-1 flex-col gap-2">
      <span className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="min-w-0 font-heading text-title font-semibold break-words">
            {item.name}
          </span>
          <ModeBadge mode={item.mode} />
        </span>
        <span className="shrink-0 font-heading text-title font-semibold tabular-nums">
          {formatMoney(item.amount)}
        </span>
      </span>
      <span className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 flex-col text-xs text-ink-secondary tabular-nums">
          <span>{describeCycle(item)}</span>
          {item.nextDueDate && <span>ถัดไป {formatDate(item.nextDueDate)}</span>}
        </span>
        <RoundBadge status={item.status} />
      </span>
    </span>
  </ListRow>
);

const SKELETON_NAME_WIDTHS = ['w-20', 'w-16', 'w-14', 'w-20'];

const RecurringListSkeleton = () => (
  <Loading>
    <Card className="divide-y divide-border p-0">
      {SKELETON_NAME_WIDTHS.map((width, index) => (
        <div key={index} className="flex flex-col gap-2 p-3">
          <div className="flex h-7 items-center justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className={width} />
              <Skeleton className="h-5 w-20" />
            </div>
            <Skeleton className="w-16" />
          </div>
          <div className="flex h-8 items-center justify-between">
            <div className="flex flex-col gap-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-28" />
            </div>
            <Skeleton className={cn('h-6', index % 3 === 0 ? 'w-16' : 'w-20')} />
          </div>
        </div>
      ))}
    </Card>
  </Loading>
);
