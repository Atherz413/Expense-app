'use client';

import { useRouter } from 'next/navigation';
import { showSuccessToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { useCreateTransaction } from '@/lib/api/transactions';
import { TransactionForm } from './transaction-form';

/** returnTo = หน้าที่กดเข้ามา */
export function RecordForm({ returnTo }: { returnTo: string }) {
  const router = useRouter();
  const create = useCreateTransaction();
  return (
    <TransactionForm
      submitLabel="บันทึกรายการ"
      onSubmit={async (input) => {
        try {
          await create.mutateAsync(input);
        } catch (error) {
          return toSubmitFailure(error);
        }
        showSuccessToast('บันทึกรายการแล้ว');
        router.replace(returnTo);
        return { ok: true };
      }}
    />
  );
}
