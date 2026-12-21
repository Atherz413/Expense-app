import { cn } from '@/lib/utils';

/** สีป้ายสถานะ (design-system ข้อ 1.5) ป้ายสีสดใช้ตัวอักษร navy-950 */
const TONE = {
  info: 'bg-info text-info-foreground',
  warning: 'bg-warning-vivid text-ink',
  danger: 'bg-danger-vivid text-ink',
  success: 'bg-success-vivid text-ink',
  neutral: 'bg-neutral text-neutral-foreground',
} as const;

export type StatusTone = keyof typeof TONE;

/** ป้ายเอียง −8° ตัวอักษรตั้งตรง มุม 2 px / Plex Thai 600 12 px (design-system 2.2 #16, 3.1) */
export function StatusBadge({ tone, children }: { tone: StatusTone; children: string }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 -skew-x-8 items-center rounded-sm px-2 py-0.5 text-xs font-semibold',
        TONE[tone],
      )}
    >
      <span className="skew-x-8 whitespace-nowrap">{children}</span>
    </span>
  );
}
