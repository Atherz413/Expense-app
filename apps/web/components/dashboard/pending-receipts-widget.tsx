'use client';

import { formatMoney } from '@expense/shared';
import { SlipBadge } from '@/components/slips/slip-badge';
import { uploadDate } from '@/components/slips/upload-date';
import { ListRow, RowText } from '@/components/ui/list-row';
import { usePendingReceipts } from '@/lib/api/dashboard';
import { SLIPS_PATH } from '@/lib/nav-items';
import { slipHref } from '@/lib/slip-path';
import { WidgetCard, WidgetError, WidgetRowsSkeleton } from './widget-card';

const TITLE = 'ต้องจัดการ';

/**
 * D ต้องจัดการ: ซ่อนทั้งการ์ดเฉพาะเมื่อโหลดสำเร็จแล้วไม่มีสลิปค้าง
 * loading และ error ต้องแสดง ไม่งั้นโหลดไม่สำเร็จจะดูเหมือนไม่มีสลิปค้าง (spec v2.38)
 * ชื่อแถว "สลิป · ร้าน" (Stitch เขียน "สลิปโอนเงิน" แต่ api ไม่มีชนิดของสลิป มีแค่ชื่อร้านที่ AI อ่านได้)
 */
export function PendingReceiptsWidget({ month, className }: { month: string; className?: string }) {
  const receipts = usePendingReceipts();
  if (receipts.data?.total === 0) return null;
  if (receipts.isPending) {
    return (
      <WidgetCard title={TITLE} loading className={className}>
        <WidgetRowsSkeleton rows={2} detailed />
      </WidgetCard>
    );
  }
  return (
    <WidgetCard title={TITLE} viewAllHref={SLIPS_PATH} className={className}>
      {!receipts.data ? (
        <WidgetError what="สลิปที่ต้องจัดการ" onRetry={() => void receipts.refetch()} />
      ) : (
        <ul className="divide-y divide-border">
          {receipts.data.items.map((receipt) => (
            <ListRow key={receipt.id} variant="widget" href={slipHref(receipt.id, month)}>
              <RowText
                title={receipt.aiMerchant ? `สลิป · ${receipt.aiMerchant}` : 'สลิป'}
                detail={[receipt.aiAmount && formatMoney(receipt.aiAmount), uploadDate(receipt)]
                  .filter(Boolean)
                  .join(' · ')}
              />
              <SlipBadge status={receipt.status} />
            </ListRow>
          ))}
        </ul>
      )}
    </WidgetCard>
  );
}
