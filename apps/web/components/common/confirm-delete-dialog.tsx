'use client';

import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { showErrorToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';

type ConfirmDeleteDialogProps = {
  open: boolean;
  onClose: () => void;
  /** เป็นคำถาม เช่น "ลบรายการนี้?" */
  title: string;
  /** บอกว่ากำลังลบอะไร */
  description: ReactNode;
  /** พูดซ้ำว่าทำอะไรกับอะไร เช่น "ลบรายการ" */
  confirmLabel: string;
  /** ยังลบไม่ได้ เช่น กำลังโหลดจำนวนที่จะถูกย้าย */
  disabled?: boolean;
  /** สำเร็จแล้ว dialog ปิดเอง ไม่สำเร็จแสดง toast และยังเปิดอยู่ */
  onConfirm: () => Promise<void>;
  /** ปุ่มกว้างเท่ากัน (Stitch ยืนยันลบรายการ) */
  evenButtons?: boolean;
};

/** ใช้กับการลบทุกอย่าง (design-system ข้อ 5.4 #5) */
export function ConfirmDeleteDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  disabled,
  onConfirm,
  evenButtons,
}: ConfirmDeleteDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  async function confirm() {
    setIsDeleting(true);
    try {
      await onConfirm();
      onClose();
    } catch (error) {
      showErrorToast(toSubmitFailure(error).message);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={title} locked={isDeleting}>
      <div className="mt-1 text-sm break-words text-ink-secondary">{description}</div>
      <DialogActions even={evenButtons}>
        <Button variant="secondary" disabled={isDeleting} onClick={onClose}>
          ยกเลิก
        </Button>
        <Button
          variant="danger"
          disabled={disabled}
          loading={isDeleting}
          loadingText="กำลังลบ..."
          onClick={() => void confirm()}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
