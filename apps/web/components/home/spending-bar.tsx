import type { SpendingStatus } from '@/lib/spending-status';
import { cn } from '@/lib/utils';

type BarStatus = Extract<SpendingStatus, { kind: 'normal' | 'near' | 'over' }>;

/** fill สีพื้นทึบ: ปกติ paper / ใกล้หมด warning / เกิน danger เต็มหลอด (design-system 1.6) */
const FILL = { normal: 'bg-paper', near: 'bg-warning-vivid', over: 'bg-danger-vivid' } as const;

/**
 * หลอดสูง 8 ไม่มีขอบ track blue-600 (design-system 8.4 #5)
 * "!" Bangers 34 หมุน +6° ขอบตัวอักษร 3.5 px กึ่งกลางแนวตั้งของหลอด ห่างขวา 4 px (8.4 #6)
 */
export function SpendingBar({ status }: { status: BarStatus }) {
  const marks = status.kind === 'over' ? '!'.repeat(status.marks) : null;
  return (
    <div className="relative w-full" data-kind={status.kind}>
      <div className="h-2 w-full overflow-hidden bg-primary">
        <div
          className={cn('h-full', FILL[status.kind])}
          style={{ width: `${Math.min(status.fillPercent, 100)}%` }}
        />
      </div>
      {marks && (
        <span
          aria-hidden
          data-testid="over-marks"
          className="pointer-events-none absolute top-1/2 right-1 -translate-y-1/2 rotate-6 font-display text-[34px] leading-none tracking-tight text-paper select-none text-outline-ink"
        >
          {marks}
        </span>
      )}
    </div>
  );
}

export const SpendingBarSkeleton = () => (
  <div aria-hidden className="h-2 w-full animate-pulse bg-primary" />
);
