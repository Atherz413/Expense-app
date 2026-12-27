import type { ReceiptStatus } from '@expense/shared';
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';

/** ป้ายสถานะของสลิป (design-system 1.5) */
const STATUS: Record<ReceiptStatus, { tone: StatusTone; label: string }> = {
  // รอคิวอ่านอยู่ ผู้ใช้ไม่ต้องแยกจากกำลังอ่าน (spec ข้อ 6.1)
  UPLOADED: { tone: 'info', label: 'กำลังอ่าน...' },
  PROCESSING: { tone: 'info', label: 'กำลังอ่าน...' },
  EXTRACTED: { tone: 'warning', label: 'รอยืนยัน' },
  FAILED: { tone: 'danger', label: 'อ่านไม่สำเร็จ' },
  CONFIRMED: { tone: 'success', label: 'ยืนยันแล้ว' },
};

export const SlipBadge = ({ status }: { status: ReceiptStatus }) => (
  <StatusBadge tone={STATUS[status].tone}>{STATUS[status].label}</StatusBadge>
);
