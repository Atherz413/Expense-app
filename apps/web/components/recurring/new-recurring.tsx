'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { v7 as uuidv7 } from 'uuid';
import { useIsOpen } from '@/components/forms/use-is-open';
import { showSuccessToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { useCreateRecurringItem } from '@/lib/api/recurring';
import { recurringItemHref } from '@/lib/recurring-path';
import { RecurringForm } from './recurring-form';

export function NewRecurring() {
  const router = useRouter();
  const create = useCreateRecurringItem();
  // สุ่มครั้งเดียวต่อการเปิดฟอร์ม ส่งใหม่หลัง timeout ได้รายการเดิม (spec ข้อ 11 "กดบันทึกซ้ำ")
  const [id] = useState(() => uuidv7());
  const isOpen = useIsOpen();
  return (
    <RecurringForm
      submitLabel="เพิ่มรายการประจำ"
      onSubmit={async (input) => {
        try {
          await create.mutateAsync({ ...input, id });
        } catch (error) {
          return toSubmitFailure(error);
        }
        showSuccessToast('เพิ่มรายการประจำแล้ว');
        if (isOpen.current) router.replace(recurringItemHref(id));
        return { ok: true };
      }}
    />
  );
}
