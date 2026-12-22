'use client';

import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { showErrorToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { cn } from '@/lib/utils';

export type ConfirmDialogProps = {
  open: boolean;
  onClose: () => void;
  /** เป็นคำถาม เช่น "ลบรายการนี้?" */
  title: string;
  /** บอกว่ากำลังทำกับอะไร */
  description: ReactNode;
  /** พูดซ้ำว่าทำอะไรกับอะไร เช่น "ลบรายการ" */
  confirmLabel: string;
  confirmVariant?: 'primary' | 'danger';
  loadingText?: string;
  /** ยังยืนยันไม่ได้ เช่น กำลังโหลดจำนวนที่จะถูกย้าย */
  disabled?: boolean;
  /** สำเร็จแล้ว dialog ปิดเอง ไม่สำเร็จแสดง toast และยังเปิดอยู่ */
  onConfirm: () => Promise<void>;
  /** ปุ่มกว้างเท่ากัน */
  evenButtons?: boolean;
};

export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  confirmVariant = 'primary',
  loadingText = 'กำลังบันทึก...',
  disabled,
  onConfirm,
  evenButtons,
}: ConfirmDialogProps) {
  const [isPending, setIsPending] = useState(false);

  async function confirm() {
    setIsPending(true);
    try {
      await onConfirm();
      onClose();
    } catch (error) {
      showErrorToast(toSubmitFailure(error).message);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={title} locked={isPending}>
      {/* Stitch: dialog ลบห่างหัวข้อ 4 (Confirm Delete) / ข้ามรอบและไม่ได้ตัดห่าง 8 */}
      <div
        className={cn(
          'text-sm text-pretty break-words text-ink-secondary',
          confirmVariant === 'danger' ? 'mt-1' : 'mt-2',
        )}
      >
        {description}
      </div>
      <DialogActions even={evenButtons}>
        <Button variant="secondary" disabled={isPending} onClick={onClose}>
          ยกเลิก
        </Button>
        <Button
          variant={confirmVariant}
          disabled={disabled}
          loading={isPending}
          loadingText={loadingText}
          onClick={() => void confirm()}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
