'use client';

import type { Transaction } from '@expense/shared';
import { ConfirmDeleteDialog } from '@/components/common/confirm-delete-dialog';
import { showSuccessToast } from '@/components/ui/toast';
import { useDeleteTransaction } from '@/lib/api/transactions';
import { describeTransaction } from './describe-transaction';

type DeleteTransactionDialogProps = {
  transaction: Transaction;
  onClose: () => void;
  onDeleted?: () => void;
};

export function DeleteTransactionDialog({
  transaction,
  onClose,
  onDeleted,
}: DeleteTransactionDialogProps) {
  const deleteTransaction = useDeleteTransaction();
  return (
    <ConfirmDeleteDialog
      open
      onClose={onClose}
      title="ลบรายการนี้?"
      description={describeTransaction(transaction)}
      confirmLabel="ลบรายการ"
      evenButtons
      onConfirm={async () => {
        await deleteTransaction.mutateAsync(transaction.id);
        showSuccessToast('ลบรายการแล้ว');
        onDeleted?.();
      }}
    />
  );
}
