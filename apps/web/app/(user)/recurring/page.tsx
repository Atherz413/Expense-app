import type { Metadata } from 'next';
import { ComingSoon } from '@/components/common/coming-soon';
import { PageShell } from '@/components/layout/page-shell';

export const metadata: Metadata = { title: 'รายการประจำ' };

// หน้าชั่วคราวจนถึง Phase 4 (spec v2.38)
export default function RecurringPage() {
  return (
    <PageShell title="รายการประจำ" width="list" back={{ href: '/home', icon: 'back' }}>
      <ComingSoon description="ตั้งรายการที่จ่ายทุกเดือนหรือทุกปีได้ที่หน้านี้" />
    </PageShell>
  );
}
