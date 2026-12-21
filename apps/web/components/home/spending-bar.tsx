import type { SpendingStatus } from '@/lib/spending-status';
import { cn } from '@/lib/utils';

type BarStatus = Extract<SpendingStatus, { kind: 'normal' | 'near' | 'over' }>;

/** fill สีพื้นทึบไม่มีลาย: ปกติ paper / ใกล้หมด warning / เกิน danger เต็มหลอด (design-system 1.6) */
const FILL = { normal: 'bg-paper', near: 'bg-warning-vivid', over: 'bg-danger-vivid' } as const;

/** หลอดสูง 12 px ขอบ 2 px track blue-600 / "!" ทับปลายขวา Bangers 32 px (desktop 40) */
export function SpendingBar({ status }: { status: BarStatus }) {
  const marks = status.kind === 'over' ? '!'.repeat(status.marks) : null;
  return (
    <div className="relative" data-kind={status.kind}>
      <div className="h-3 w-full overflow-hidden border-2 border-ink bg-primary">
        <div
          className={cn('h-full', FILL[status.kind])}
          style={{ width: `${Math.min(status.fillPercent, 100)}%` }}
        />
      </div>
      {marks && (
        <span
          aria-hidden
          data-testid="over-marks"
          className="absolute -right-0.5 -bottom-1.5 -rotate-6 font-display text-[32px] leading-none text-paper text-outline-ink md:text-[40px]"
        >
          {marks}
        </span>
      )}
    </div>
  );
}

export const SpendingBarSkeleton = () => (
  <div aria-hidden className="h-3 w-full animate-pulse bg-primary" />
);
