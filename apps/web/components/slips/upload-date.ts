import { formatDate, todayInBangkok } from '@expense/shared';

/** วันที่อัปโหลดตามเวลาไทย เช่น "11 Dec 2026" */
export const uploadDate = ({ createdAt }: { createdAt: string }) =>
  formatDate(todayInBangkok(new Date(createdAt)));
