'use client';

import { describeCycle, formatMoney, type RecurringItemDetail } from '@expense/shared';
import { Repeat } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDeleteDialog } from '@/components/common/confirm-delete-dialog';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListCardSkeleton, Loading, Skeleton } from '@/components/ui/skeleton';
import { showSuccessToast } from '@/components/ui/toast';
import { isNotFound } from '@/lib/api/errors';
import { useDeleteRecurringItem, useRecurringItem } from '@/lib/api/recurring';
import { RECURRING_PATH } from '@/lib/nav-items';
import { recurringEditHref } from '@/lib/recurring-path';
import { OpenRoundCard } from './open-round-card';
import { ModeBadge } from './recurring-badges';
import { RecurringItemError } from './recurring-item-error';
import { RoundHistory } from './round-history';

export function RecurringDetail({ id }: { id: string }) {
  const item = useRecurringItem(id);
  // เช็คไม่พบก่อน data: ลบไปแล้วจากอีกเครื่อง ค่าที่จำไว้ยังอยู่แต่ใช้ไม่ได้แล้ว
  if (item.data && !isNotFound(item.error)) return <Detail item={item.data} />;
  if (item.isPending) return <DetailSkeleton />;
  return <RecurringItemError error={item.error} onRetry={() => void item.refetch()} />;
}

function Detail({ item }: { item: RecurringItemDetail }) {
  const [isDeleting, setIsDeleting] = useState(false);
  // รอบแรกที่กดได้ใช้ปุ่มหลัก ใบต่อไปใช้ปุ่มรอง ไม่มีปุ่มหลัก 2 ปุ่มในจอเดียว (design-system 8.6 #1)
  const [firstRound] = item.openRounds;
  return (
    <>
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 font-heading text-headline-lg font-bold break-words">
            {item.name}
          </h2>
          <ModeBadge mode={item.mode} />
        </div>
        <div className="flex flex-col gap-1">
          <span className="font-heading text-display font-bold tabular-nums">
            {formatMoney(item.amount)}
          </span>
          <span className="flex items-center gap-1 text-sm text-ink-secondary">
            <Repeat aria-hidden className="size-4 shrink-0" />
            {describeCycle(item)}
          </span>
        </div>
      </Card>
      {item.openRounds.map((round) => (
        <OpenRoundCard
          key={round.id}
          item={item}
          round={round}
          isFirst={round === firstRound}
          isOnly={item.openRounds.length === 1}
        />
      ))}
      <RoundHistory item={item} />
      <div className="flex items-center justify-center gap-8">
        <ButtonLink variant="link" href={recurringEditHref(item.id)} className="px-2 leading-5">
          แก้ไข
        </ButtonLink>
        <Button
          variant="link"
          className="px-2 leading-5 text-destructive"
          onClick={() => setIsDeleting(true)}
        >
          ลบรายการประจำ
        </Button>
      </div>
      {isDeleting && <DeleteItemDialog item={item} onClose={() => setIsDeleting(false)} />}
    </>
  );
}

function DeleteItemDialog({ item, onClose }: { item: RecurringItemDetail; onClose: () => void }) {
  const router = useRouter();
  const deleteItem = useDeleteRecurringItem();
  return (
    <ConfirmDeleteDialog
      open
      onClose={onClose}
      title="ลบรายการประจำนี้?"
      description={
        <>
          <p>{[item.name, formatMoney(item.amount), describeCycle(item)].join(' · ')}</p>
          <p>รายการที่ลงบัญชีไปแล้วยังอยู่</p>
        </>
      }
      confirmLabel="ลบรายการประจำ"
      onConfirm={async () => {
        await deleteItem.mutateAsync(item.id);
        showSuccessToast('ลบรายการประจำแล้ว');
        router.replace(RECURRING_PATH);
      }}
    />
  );
}

const DetailSkeleton = () => (
  <Loading className="flex flex-col gap-4">
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-6 w-28" />
        <Skeleton className="h-7 w-24" />
      </div>
      <Skeleton className="h-8 w-36" />
      <Skeleton className="w-32" />
    </Card>
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-3 w-16" />
          <Skeleton className="h-5 w-24" />
        </div>
        <Skeleton className="h-7 w-24" />
      </div>
      <Skeleton className="h-11" />
    </Card>
    <Skeleton className="h-5 w-36" />
    <ListCardSkeleton rows={3} detailed />
  </Loading>
);
