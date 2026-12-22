'use client';

import type { RecurringItemDetail } from '@expense/shared';
import { useRouter } from 'next/navigation';
import { useIsOpen } from '@/components/forms/use-is-open';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { showSuccessToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { useRecurringItem, useUpdateRecurringItem } from '@/lib/api/recurring';
import { recurringItemHref } from '@/lib/recurring-path';
import { RecurringForm } from './recurring-form';
import { RecurringItemError } from './recurring-item-error';

export function EditRecurring({ id }: { id: string }) {
  const item = useRecurringItem(id);
  // ฟอร์มจำค่าตอนเปิดครั้งเดียว จึงรอค่าล่าสุดก่อน ไม่ใช้ค่าที่จำไว้จากหน้าก่อนซึ่งอาจเก่า
  if (!item.isFetchedAfterMount) return <EditSkeleton />;
  if (item.data) return <EditForm item={item.data} />;
  return <RecurringItemError error={item.error} onRetry={() => void item.refetch()} />;
}

function EditForm({ item }: { item: RecurringItemDetail }) {
  const router = useRouter();
  const update = useUpdateRecurringItem(item.id);
  const isOpen = useIsOpen();
  return (
    <RecurringForm
      item={item}
      submitLabel="บันทึกการแก้ไข"
      onSubmit={async (input) => {
        try {
          await update.mutateAsync(input);
        } catch (error) {
          return toSubmitFailure(error);
        }
        showSuccessToast('บันทึกการแก้ไขแล้ว');
        if (isOpen.current) router.replace(recurringItemHref(item.id));
        return { ok: true };
      }}
    />
  );
}

const EditSkeleton = () => (
  <Loading className="flex flex-col gap-4">
    <Skeleton className="h-18" />
    <Skeleton className="h-22" />
    <Skeleton className="h-24" />
    <Skeleton className="h-18" />
    <Skeleton className="h-32" />
    <Skeleton className="h-24" />
  </Loading>
);
