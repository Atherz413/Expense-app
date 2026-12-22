'use client';

import { formatDate, formatSignedMoney } from '@expense/shared';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { showSuccessToast } from '@/components/ui/toast';
import { useMarkNotCharged } from '@/lib/api/recurring';

type NotChargedDialogProps = {
  name: string;
  /** รอบที่ระบบลงบัญชีให้แล้ว */
  round: { id: string; dueDate: string; amount: string };
  onClose: () => void;
};

/** ใช้ทั้งหน้ารายละเอียดและ widget C ใน Dashboard */
export function NotChargedDialog({ name, round, onClose }: NotChargedDialogProps) {
  const markNotCharged = useMarkNotCharged();
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      title={`${name} ไม่ได้ตัดรอบนี้?`}
      description={`ลบรายการ ${formatSignedMoney('EXPENSE', round.amount)} ที่ระบบลงให้เมื่อ ${formatDate(round.dueDate)}`}
      confirmLabel="ไม่ได้ตัด"
      evenButtons
      onConfirm={async () => {
        await markNotCharged.mutateAsync(round.id);
        showSuccessToast('ลบรายการที่ลงไว้แล้ว');
      }}
    />
  );
}
