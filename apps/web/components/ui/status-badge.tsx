import { cn } from '@/lib/utils';

/** สีป้ายสถานะ (design-system 1.5) / ขอบ 2 px: navy-950 ยกเว้น info ใช้ blue-600 (design-system 8.1 #11) */
const TONE = {
  info: 'border-primary bg-info text-info-foreground',
  warning: 'border-ink bg-warning-vivid text-ink',
  danger: 'border-ink bg-danger-vivid text-ink',
  success: 'border-ink bg-success-vivid text-ink',
  neutral: 'border-ink bg-neutral text-neutral-foreground',
  /** ไม่ใช่สถานะ เช่น โหมดของรายการประจำ */
  outline: 'border-primary bg-card text-primary',
} as const;

export type StatusTone = keyof typeof TONE;

/** ป้ายเอียง −12° ตัวอักษรตั้งตรง px 8 py 4 มุม 4 Kanit 12 / 16 */
export function StatusBadge({ tone, children }: { tone: StatusTone; children: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 -skew-x-12 items-center rounded-md border-2 px-2 py-1 font-heading text-xs font-medium',
        TONE[tone],
      )}
    >
      <span className="skew-x-12 whitespace-nowrap">{children}</span>
    </span>
  );
}
