import type { ReceiptStatus } from '@expense/shared';
import { StatusBadge, type StatusTone } from '@/components/ui/status-badge';

/** ป้ายสถานะของสลิป (design-system 1.5) */
const STATUS: Record<ReceiptStatus, { tone: StatusTone; label: string }> = {
  // ชั่วคราวเฉพาะ Phase 5 ที่ยังไม่มี AI / Phase 6 เปลี่ยนกลับเป็น "กำลังอ่าน..." (spec ข้อ 6.1)
  UPLOADED: { tone: 'info', label: 'อัปโหลดแล้ว' },
  PROCESSING: { tone: 'info', label: 'กำลังอ่าน...' },
  EXTRACTED: { tone: 'warning', label: 'รอยืนยัน' },
  FAILED: { tone: 'danger', label: 'อ่านไม่สำเร็จ' },
  CONFIRMED: { tone: 'success', label: 'ยืนยันแล้ว' },
};

export const SlipBadge = ({ status }: { status: ReceiptStatus }) => (
  <StatusBadge tone={STATUS[status].tone}>{STATUS[status].label}</StatusBadge>
);
