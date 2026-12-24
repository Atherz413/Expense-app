'use client';

import type { Receipt } from '@expense/shared';
import { FileQuestion } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ConfirmDeleteDialog } from '@/components/common/confirm-delete-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { showSuccessToast } from '@/components/ui/toast';
import { isNotFound } from '@/lib/api/errors';
import { useDeleteReceipt, useReceipt, useReceiptImageUrl } from '@/lib/api/receipts';
import { SLIPS_PATH } from '@/lib/nav-items';
import { SlipBadge } from './slip-badge';
import { uploadDate } from './upload-date';

/** ดูรูปและลบสลิป / Phase 6 เติมฟอร์มยืนยันในหน้านี้ (spec ข้อ 10 F1) */
export function SlipDetail({ id }: { id: string }) {
  const receipt = useReceipt(id);
  // เช็คก่อน data เพราะสลิปที่เคยโหลดไว้อาจถูกลบจากอีกเครื่อง
  if (isNotFound(receipt.error)) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="ไม่พบสลิปนี้"
        description="สลิปอาจถูกลบไปแล้ว"
        action={
          <ButtonLink variant="secondary" href={SLIPS_PATH}>
            กลับไปหน้าสลิป
          </ButtonLink>
        }
      />
    );
  }
  if (receipt.data) return <Slip receipt={receipt.data} />;
  if (receipt.isPending) {
    return (
      <Loading className="flex flex-col gap-4">
        <Skeleton className="h-96" />
        <Skeleton className="h-6" />
        <Skeleton className="h-10" />
      </Loading>
    );
  }
  return (
    <ErrorState
      description="ไม่สามารถดึงสลิปได้ กรุณาลองใหม่อีกครั้ง"
      onRetry={() => void receipt.refetch()}
    />
  );
}

function Slip({ receipt }: { receipt: Receipt }) {
  const router = useRouter();
  const deleteReceipt = useDeleteReceipt();
  const [isDeleting, setIsDeleting] = useState(false);
  const uploadedOn = `อัปโหลดเมื่อ ${uploadDate(receipt)}`;
  return (
    <>
      <SlipImage id={receipt.id} />
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-ink-secondary tabular-nums">{uploadedOn}</p>
        <SlipBadge status={receipt.status} />
      </div>
      {/* ยืนยันแล้วลบได้จากรายการที่ผูกอยู่เท่านั้น (spec ข้อ 7) / ถูกยืนยันระหว่างเปิด dialog อยู่ dialog ปิดไปด้วย */}
      {receipt.status !== 'CONFIRMED' && (
        <>
          <Button
            variant="secondary"
            className="text-destructive"
            onClick={() => setIsDeleting(true)}
          >
            ลบสลิป
          </Button>
          <ConfirmDeleteDialog
            open={isDeleting}
            onClose={() => setIsDeleting(false)}
            title="ลบสลิปนี้?"
            description={uploadedOn}
            confirmLabel="ลบสลิป"
            evenButtons
            onConfirm={async () => {
              await deleteReceipt.mutateAsync(receipt.id);
              showSuccessToast('ลบสลิปแล้ว');
              router.replace(SLIPS_PATH);
            }}
          />
        </>
      )}
    </>
  );
}

function SlipImage({ id }: { id: string }) {
  const image = useReceiptImageUrl(id);
  /** ลิงก์ที่เปิดรูปไม่ได้ เช่น หมดอายุแล้ว */
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  const url = image.data?.url;
  const isBroken = image.isError || url === brokenUrl;

  if (image.isPending || (isBroken && image.isFetching)) {
    return (
      <Loading>
        <Skeleton className="h-96" />
      </Loading>
    );
  }
  if (isBroken) {
    return (
      <ErrorState
        description="ไม่สามารถเปิดรูปสลิปได้ กรุณาลองใหม่อีกครั้ง"
        onRetry={() => {
          setBrokenUrl(null);
          void image.refetch();
        }}
      />
    );
  }
  return (
    <Card className="p-2">
      {/* ไม่ใช้ next/image เพราะ server ของ Next จะเก็บสำเนารูปสลิป (spec ข้อ 9) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt="รูปสลิป"
        referrerPolicy="no-referrer"
        className="min-h-48 w-full rounded-sm bg-muted object-contain"
        onError={() => setBrokenUrl(url ?? null)}
      />
    </Card>
  );
}
