import { addMonths, currentMonthInBangkok, formatMonth } from '@expense/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { dashboardHref } from '@/lib/dashboard-path';

/** ‹ Dec 2026 › เลื่อนเกินเดือนปัจจุบันไม่ได้ (spec v2.38) ปุ่มที่ใช้ไม่ได้ซ่อน ไม่ปิดใช้งาน */
export function MonthPicker({ month }: { month: string }) {
  const isCurrent = month >= currentMonthInBangkok();
  return (
    <nav aria-label="เลือกเดือน" className="grid grid-cols-[44px_1fr_44px] items-center">
      <ButtonLink
        variant="icon"
        href={dashboardHref(addMonths(month, -1))}
        aria-label={`เดือนก่อน (${formatMonth(addMonths(month, -1))})`}
      >
        <ChevronLeft aria-hidden className="size-6" />
      </ButtonLink>
      <p aria-live="polite" className="text-center font-heading text-xl font-semibold">
        {formatMonth(month)}
      </p>
      {isCurrent ? (
        <span />
      ) : (
        <ButtonLink
          variant="icon"
          href={dashboardHref(addMonths(month, 1))}
          aria-label={`เดือนถัดไป (${formatMonth(addMonths(month, 1))})`}
        >
          <ChevronRight aria-hidden className="size-6" />
        </ButtonLink>
      )}
    </nav>
  );
}
