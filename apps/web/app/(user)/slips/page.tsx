import type { Metadata } from 'next';
import { ComingSoon } from '@/components/common/coming-soon';
import { PageShell } from '@/components/layout/page-shell';

export const metadata: Metadata = { title: 'สลิป' };

// หน้าชั่วคราวจนถึง Phase 5 (spec v2.38)
export default function SlipsPage() {
  return (
    <PageShell title="สลิป" width="list" back={{ href: '/home', icon: 'back' }}>
      <ComingSoon description="สแกนสลิปและดูสลิปที่ต้องจัดการได้ที่หน้านี้" />
    </PageShell>
  );
}
