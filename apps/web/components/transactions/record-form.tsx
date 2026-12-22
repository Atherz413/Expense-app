'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { v7 as uuidv7 } from 'uuid';
import { useIsOpen } from '@/components/forms/use-is-open';
import { showSuccessToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { useCreateTransaction } from '@/lib/api/transactions';
import { TransactionForm } from './transaction-form';

/** returnTo = หน้าที่กดเข้ามา */
export function RecordForm({ returnTo }: { returnTo: string }) {
  const router = useRouter();
  const create = useCreateTransaction();
  // สุ่มครั้งเดียวต่อการเปิดฟอร์ม กดบันทึกซ้ำหรือส่งใหม่หลัง timeout จะได้ไม่เป็นรายการซ้ำ (spec ข้อ 11)
  const [id] = useState(() => uuidv7());
  const isOpen = useIsOpen();
  return (
    <TransactionForm
      submitLabel="บันทึกรายการ"
      onSubmit={async (input) => {
        try {
          await create.mutateAsync({ ...input, id });
        } catch (error) {
          return toSubmitFailure(error);
        }
        showSuccessToast('บันทึกรายการแล้ว');
        if (isOpen.current) router.replace(returnTo);
        return { ok: true };
      }}
    />
  );
}
