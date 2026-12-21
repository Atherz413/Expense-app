import { addMonths, currentMonthInBangkok, formatMonth } from '@expense/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { dashboardHref } from '@/lib/dashboard-path';
import { cn } from '@/lib/utils';

/** ปุ่ม 24 × 24 พื้น paper ขอบ 2 มุม 4 ไอคอน 16 / พื้นที่กด 44 (design-system 8.3 #1) */
const ARROW =
  'relative inline-flex size-6 items-center justify-center rounded-md border-2 border-ink bg-paper after:absolute after:-inset-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';

/** ‹ Dec 2026 › ในกล่องขาว / เดือนปัจจุบัน: › แสดงแต่กดไม่ได้ (spec v2.39) */
export function MonthPicker({ month }: { month: string }) {
  const isCurrent = month >= currentMonthInBangkok();
  const previous = addMonths(month, -1);
  const next = addMonths(month, 1);
  return (
    <nav
      aria-label="เลือกเดือน"
      className="flex items-center justify-between rounded-md border-2 border-ink bg-card px-3 py-2 shadow-hard-xs"
    >
      <Link
        href={dashboardHref(previous)}
        aria-label={`เดือนก่อน (${formatMonth(previous)})`}
        className={cn(ARROW, 'active:translate-[2px]')}
      >
        <ChevronLeft aria-hidden className="size-4" strokeWidth={2.5} />
      </Link>
      <p aria-live="polite" className="font-heading text-title font-semibold tabular-nums">
        {formatMonth(month)}
      </p>
      {isCurrent ? (
        <button
          type="button"
          disabled
          aria-label="เดือนถัดไป (ยังไม่ถึง)"
          className={cn(ARROW, 'cursor-not-allowed opacity-60')}
        >
          <ChevronRight aria-hidden className="size-4" strokeWidth={2.5} />
        </button>
      ) : (
        <Link
          href={dashboardHref(next)}
          aria-label={`เดือนถัดไป (${formatMonth(next)})`}
          className={cn(ARROW, 'active:translate-[2px]')}
        >
          <ChevronRight aria-hidden className="size-4" strokeWidth={2.5} />
        </Link>
      )}
    </nav>
  );
}
