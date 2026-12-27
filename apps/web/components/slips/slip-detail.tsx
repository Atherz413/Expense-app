'use client';

import { isBeingRead, type ReceiptDetail } from '@expense/shared';
import { FileQuestion } from 'lucide-react';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { PageShell } from '@/components/layout/page-shell';
import { ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { isNotFound } from '@/lib/api/errors';
import { useReceipt } from '@/lib/api/receipts';
import { SLIPS_PATH } from '@/lib/nav-items';
import { ConfirmSlip } from './confirm-slip';
import { SlipBadge } from './slip-badge';
import { SlipPicture } from './slip-picture';
import { SlipReading } from './slip-reading';
import { uploadDate } from './upload-date';
import { useSlipImage } from './use-slip-image';

type SlipDetailProps = {
  id: string;
  /** เปิดมาจากสรุปภาพรวมของเดือนนี้ บันทึกครบแล้วกลับไปที่นั่น */
  dashboardMonth?: string;
};

/** กำลังอ่าน → ฟอร์มยืนยัน → รูปอย่างเดียวเมื่อยืนยันแล้ว (spec ข้อ 10 F1) */
export function SlipDetail({ id, dashboardMonth }: SlipDetailProps) {
  const receipt = useReceipt(id);
  // เช็คก่อน data เพราะสลิปที่เคยโหลดไว้อาจถูกลบจากอีกเครื่อง
  if (isNotFound(receipt.error)) {
    return (
      <SlipShell title="สลิป">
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
      </SlipShell>
    );
  }
  if (receipt.data) return <Slip receipt={receipt.data} dashboardMonth={dashboardMonth} />;
  return (
    <SlipShell title="ยืนยันสลิป">
      {receipt.isPending ? (
        <SlipSkeleton />
      ) : (
        <ErrorState
          description="ไม่สามารถดึงสลิปได้ กรุณาลองใหม่อีกครั้ง"
          onRetry={() => void receipt.refetch()}
        />
      )}
    </SlipShell>
  );
}

function Slip({ receipt, dashboardMonth }: { receipt: ReceiptDetail; dashboardMonth?: string }) {
  const image = useSlipImage(receipt.id);
  if (receipt.status === 'CONFIRMED') {
    return (
      <SlipShell title="สลิป">
        <Card className="p-2">
          <SlipPicture image={image} />
        </Card>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-ink-secondary tabular-nums">อัปโหลดเมื่อ {uploadDate(receipt)}</p>
          <SlipBadge status={receipt.status} />
        </div>
      </SlipShell>
    );
  }
  return (
    <SlipShell title="ยืนยันสลิป">
      {isBeingRead(receipt) ? (
        <SlipReading image={image} />
      ) : (
        <ConfirmSlip receipt={receipt} image={image} dashboardMonth={dashboardMonth} />
      )}
    </SlipShell>
  );
}

const SlipShell = ({ title, children }: { title: string; children: ReactNode }) => (
  <PageShell title={title} width="form" back={{ href: SLIPS_PATH, icon: 'back' }}>
    {children}
  </PageShell>
);

const SlipSkeleton = () => (
  <Loading className="flex flex-col gap-4">
    <Skeleton className="h-21" />
    <Skeleton className="h-10" />
    <Skeleton className="h-11" />
    <Skeleton className="h-16" />
    <Skeleton className="h-22" />
    <Skeleton className="h-12" />
  </Loading>
);
