import type { OccurrenceStatus, RecurringMode } from '@expense/shared';
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';
import { MODE_OPTIONS } from '@/lib/labels';

/** ป้ายสถานะของรอบ (design-system 1.5) */
const STATUS: Record<OccurrenceStatus, { tone: StatusTone; label: string }> = {
  UPCOMING: { tone: 'info', label: 'รอครบกำหนด' },
  PAID: { tone: 'success', label: 'จ่ายแล้ว' },
  OVERDUE: { tone: 'danger', label: 'เลยกำหนด' },
  SKIPPED: { tone: 'neutral', label: 'ข้ามแล้ว' },
};

export const RoundBadge = ({ status }: { status: OccurrenceStatus }) => (
  <StatusBadge tone={STATUS[status].tone}>{STATUS[status].label}</StatusBadge>
);

export const ModeBadge = ({ mode }: { mode: RecurringMode }) => (
  <StatusBadge tone="outline">
    {MODE_OPTIONS.find((option) => option.value === mode)?.label ?? ''}
  </StatusBadge>
);
