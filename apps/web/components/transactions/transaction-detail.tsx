'use client';

import type { Transaction, TransactionSource } from '@expense/shared';
import {
  CalendarSync,
  FileInput,
  FileQuestion,
  type LucideIcon,
  MessageCircle,
  ReceiptText,
  SquarePen,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button, ButtonLink } from '@/components/ui/button';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { SmallLink } from '@/components/ui/small-link';
import { showSuccessToast } from '@/components/ui/toast';
import { isNotFound, toSubmitFailure } from '@/lib/api/errors';
import { useTransaction, useUpdateTransaction } from '@/lib/api/transactions';
import { HISTORY_PATH } from '@/lib/history-path';
import { recurringItemHref } from '@/lib/recurring-path';
import { slipHref } from '@/lib/slip-path';
import { DeleteTransactionDialog } from './delete-transaction-dialog';
import { TransactionForm } from './transaction-form';

const SOURCE: Record<TransactionSource, { label: string; icon: LucideIcon }> = {
  // Stitch มีแต่สลิป (receipt-text) แหล่งอื่นใช้ไอคอนเดียวกับเมนู Home ของฟีเจอร์นั้น (ผู้ใช้รับ 22 Dec 2026)
  MANUAL: { label: 'บันทึกเอง', icon: SquarePen },
  RECEIPT: { label: 'สลิป', icon: ReceiptText },
  RECURRING: { label: 'รายการประจำ', icon: CalendarSync },
  LINE: { label: 'แชท LINE', icon: MessageCircle },
  IMPORT: { label: 'นำเข้าข้อมูล', icon: FileInput },
};

export function TransactionDetail({ id }: { id: string }) {
  const transaction = useTransaction(id);
  if (transaction.data) return <EditTransaction transaction={transaction.data} />;
  if (transaction.isPending) return <DetailSkeleton />;

  if (isNotFound(transaction.error)) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="ไม่พบรายการนี้"
        description="รายการอาจถูกลบไปแล้ว"
        action={
          <ButtonLink variant="secondary" href={HISTORY_PATH}>
            กลับไปประวัติรายการ
          </ButtonLink>
        }
      />
    );
  }
  return (
    <ErrorState
      description="ไม่สามารถดึงรายการได้ กรุณาลองใหม่อีกครั้ง"
      onRetry={() => void transaction.refetch()}
    />
  );
}

function EditTransaction({ transaction }: { transaction: Transaction }) {
  const router = useRouter();
  const update = useUpdateTransaction(transaction.id);
  const [isDeleting, setIsDeleting] = useState(false);
  const source = SOURCE[transaction.source];
  return (
    <>
      {/* Stitch: ขอบ 2 เงา 2 px `px 12 / py 8` */}
      <div className="flex items-center justify-between gap-2 rounded-md border-2 border-ink bg-card px-3 py-2 text-sm shadow-hard-xs">
        <p className="flex items-center gap-2">
          <source.icon aria-hidden className="size-4 shrink-0" />
          แหล่งที่มา: {source.label}
        </p>
        {transaction.recurringItemId && (
          <SmallLink href={recurringItemHref(transaction.recurringItemId)}>ดูรายการประจำ</SmallLink>
        )}
        {transaction.receiptId && (
          <SmallLink href={slipHref(transaction.receiptId)}>ดูสลิป</SmallLink>
        )}
      </div>
      <TransactionForm
        transaction={transaction}
        submitLabel="บันทึกการแก้ไข"
        onSubmit={async (input) => {
          try {
            await update.mutateAsync(input);
          } catch (error) {
            return toSubmitFailure(error);
          }
          showSuccessToast('บันทึกการแก้ไขแล้ว');
          return { ok: true };
        }}
        secondaryAction={
          <Button
            variant="secondary"
            className="text-destructive"
            onClick={() => setIsDeleting(true)}
          >
            ลบรายการ
          </Button>
        }
      />
      {isDeleting && (
        <DeleteTransactionDialog
          transaction={transaction}
          onClose={() => setIsDeleting(false)}
          onDeleted={() => router.replace(HISTORY_PATH)}
        />
      )}
    </>
  );
}

const DetailSkeleton = () => (
  <Loading className="flex flex-col gap-4">
    <Skeleton className="h-10" />
    <Skeleton className="h-11" />
    <Skeleton className="h-16" />
    <Skeleton className="h-22" />
    <Skeleton className="h-11" />
    <Skeleton className="h-11" />
  </Loading>
);
