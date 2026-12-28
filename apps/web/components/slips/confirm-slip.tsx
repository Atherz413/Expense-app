'use client';

import type { ReceiptDetail, TransactionInput } from '@expense/shared';
import { Sparkles, TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDeleteDialog } from '@/components/common/confirm-delete-dialog';
import { useIsOpen } from '@/components/forms/use-is-open';
import { type AiField, TransactionForm } from '@/components/transactions/transaction-form';
import { Button } from '@/components/ui/button';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { useConfirmReceipt, useDeleteReceipt, useRetryReceipt } from '@/lib/api/receipts';
import { dashboardHref } from '@/lib/dashboard-path';
import { SLIPS_PATH } from '@/lib/nav-items';
import { slipHref } from '@/lib/slip-path';
import { SlipCard } from './slip-card';
import { uploadDate } from './upload-date';
import type { SlipImage } from './use-slip-image';

type ConfirmSlipProps = {
  receipt: ReceiptDetail;
  image: SlipImage;
  /** เปิดมาจากสรุปภาพรวมของเดือนนี้ */
  dashboardMonth?: string;
};

/** ตรวจค่าที่ AI กรอกแล้วบันทึกเป็นรายการ / อ่านไม่ได้ก็กรอกเองได้ (spec ข้อ 10 F1) */
export function ConfirmSlip({ receipt, image, dashboardMonth }: ConfirmSlipProps) {
  const router = useRouter();
  const isOpen = useIsOpen();
  const confirm = useConfirmReceipt(receipt.id);
  const [isDeleting, setIsDeleting] = useState(false);
  const { initial, aiFields } = readAiValues(receipt);
  return (
    <>
      <SlipCard receipt={receipt} image={image} />
      {receipt.status === 'FAILED' ? <FailedBanner receipt={receipt} /> : <AiBanner />}
      <TransactionForm
        // อ่านใหม่จากเครื่องอื่นแล้วสำเร็จ → เริ่มฟอร์มใหม่จากค่าของ AI / โหลดซ้ำเฉยๆ ค่าที่พิมพ์ไว้ไม่หาย
        key={receipt.status}
        initial={initial}
        aiFields={aiFields}
        submitLabel="บันทึกรายการ"
        onSubmit={async (input) => {
          let result;
          try {
            result = await confirm.mutateAsync(input);
          } catch (error) {
            return toSubmitFailure(error);
          }
          const { remaining, nextReceiptId } = result;
          showSuccessToast(nextReceiptId ? `บันทึกแล้ว เหลืออีก ${remaining} ใบ` : 'บันทึกรายการแล้ว');
          // replace: กดย้อนกลับแล้วไม่กลับมาที่ฟอร์มของใบที่บันทึกไปแล้ว
          if (isOpen.current) {
            router.replace(
              nextReceiptId
                ? slipHref(nextReceiptId, dashboardMonth)
                : dashboardMonth
                  ? dashboardHref(dashboardMonth)
                  : SLIPS_PATH,
            );
          }
          return { ok: true };
        }}
        secondaryAction={
          <Button
            variant="secondary"
            className="text-destructive"
            onClick={() => setIsDeleting(true)}
          >
            ลบสลิป
          </Button>
        }
      />
      <DeleteSlipDialog
        receipt={receipt}
        open={isDeleting}
        onClose={() => setIsDeleting(false)}
        onDeleted={() => router.replace(SLIPS_PATH)}
      />
    </>
  );
}

/** เฉพาะช่องที่ AI ให้ค่ามา ช่องอื่นใช้ค่าเริ่มต้นของฟอร์มและไม่มีป้าย "AI" */
function readAiValues({ status, amount, aiCategoryId, aiDate, aiMerchant }: ReceiptDetail) {
  const initial: Partial<Pick<TransactionInput, AiField>> = {};
  if (status === 'EXTRACTED') {
    if (amount) initial.amount = amount;
    if (aiCategoryId) initial.categoryId = aiCategoryId;
    if (aiDate) initial.date = aiDate;
    if (aiMerchant) initial.note = aiMerchant;
  }
  return { initial, aiFields: new Set(Object.keys(initial) as AiField[]) };
}

const AiBanner = () => (
  <p className="flex items-center gap-2 rounded-md border-2 border-primary bg-info px-3 py-2 font-heading text-sm text-info-foreground">
    <Sparkles aria-hidden className="size-4 shrink-0" />
    AI กรอกให้แล้ว ตรวจก่อนบันทึก
  </p>
);

/** ลองใหม่ครบแล้วแถบเดิมไม่มีปุ่ม (design-system 8.7 #11) */
function FailedBanner({ receipt }: { receipt: ReceiptDetail }) {
  const retry = useRetryReceipt(receipt.id);
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border-2 border-ink bg-warning-vivid p-3 shadow-hard-sm">
      <div className="flex min-w-0 items-start gap-2">
        <TriangleAlert aria-hidden className="mt-1 size-4 shrink-0" strokeWidth={2.5} />
        <div className="min-w-0">
          <h2 className="font-heading text-title font-semibold">AI อ่านสลิปนี้ไม่ได้</h2>
          <p className="text-sm">กรอกข้อมูลด้านล่างได้เลย</p>
        </div>
      </div>
      {receipt.retriesLeft > 0 && (
        <Button
          variant="small"
          loading={retry.isPending}
          onClick={() =>
            retry.mutate(undefined, {
              onError: (error) => showErrorToast(toSubmitFailure(error).message),
            })
          }
        >
          ลองใหม่
        </Button>
      )}
    </div>
  );
}

type DeleteSlipDialogProps = {
  receipt: ReceiptDetail;
  open: boolean;
  onClose: () => void;
  onDeleted: () => void;
};

function DeleteSlipDialog({ receipt, open, onClose, onDeleted }: DeleteSlipDialogProps) {
  const deleteReceipt = useDeleteReceipt();
  return (
    <ConfirmDeleteDialog
      open={open}
      onClose={onClose}
      title="ลบสลิปนี้?"
      description={`อัปโหลดเมื่อ ${uploadDate(receipt)}`}
      confirmLabel="ลบสลิป"
      evenButtons
      onConfirm={async () => {
        await deleteReceipt.mutateAsync(receipt.id);
        showSuccessToast('ลบสลิปแล้ว');
        onDeleted();
      }}
    />
  );
}
