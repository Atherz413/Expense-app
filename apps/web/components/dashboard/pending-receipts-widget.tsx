'use client';

import { formatDate, formatMoney, todayInBangkok } from '@expense/shared';
import { ListRow } from '@/components/ui/list-row';
import { StatusBadge } from '@/components/ui/status-badge';
import { usePendingReceipts } from '@/lib/api/dashboard';
import { SLIPS_PATH } from '@/lib/nav-items';
import { WidgetCard, WidgetError, WidgetRowsSkeleton } from './widget-card';

const TITLE = 'ต้องจัดการ';

/**
 * D ต้องจัดการ: ซ่อนทั้งการ์ดเฉพาะเมื่อโหลดสำเร็จแล้วไม่มีสลิปค้าง
 * loading และ error ต้องแสดง ไม่งั้นโหลดไม่สำเร็จจะดูเหมือนไม่มีสลิปค้าง (spec v2.38)
 */
export function PendingReceiptsWidget() {
  const receipts = usePendingReceipts();
  if (receipts.data?.total === 0) return null;

  return (
    <WidgetCard title={TITLE} viewAllHref={SLIPS_PATH}>
      {receipts.isPending ? (
        <WidgetRowsSkeleton rows={2} />
      ) : !receipts.data ? (
        <WidgetError onRetry={() => void receipts.refetch()} />
      ) : (
        <ul className="-mx-4 divide-y divide-border border-t border-border">
          {receipts.data.items.map((receipt) => (
            // หน้ายืนยันสลิปมาใน Phase 6 ตอนนี้ไปหน้าสลิป
            <ListRow key={receipt.id} href={SLIPS_PATH}>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">
                  {receipt.aiMerchant ? `สลิป · ${receipt.aiMerchant}` : 'สลิป'}
                </span>
                <span className="block text-sm text-ink-secondary tabular-nums">
                  {[
                    receipt.aiAmount && formatMoney(receipt.aiAmount),
                    formatDate(todayInBangkok(new Date(receipt.createdAt))),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <span className="pr-3">
                {receipt.status === 'FAILED' ? (
                  <StatusBadge tone="danger">อ่านไม่สำเร็จ</StatusBadge>
                ) : (
                  <StatusBadge tone="warning">รอยืนยัน</StatusBadge>
                )}
              </span>
            </ListRow>
          ))}
        </ul>
      )}
    </WidgetCard>
  );
}
