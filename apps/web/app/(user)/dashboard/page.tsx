import type { Metadata } from 'next';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import { PageShell } from '@/components/layout/page-shell';
import { readMonth } from '@/lib/dashboard-path';

// ชื่อหน้าบนจอเป็นไทย ป้ายไอคอนบน Home เป็น DASHBOARD (spec v2.26)
export const metadata: Metadata = { title: 'สรุปภาพรวม' };

export default async function DashboardPage({ searchParams }: PageProps<'/dashboard'>) {
  const { month } = await searchParams;
  return (
    <PageShell title="สรุปภาพรวม" width="wide" back={{ href: '/home', icon: 'back' }}>
      <DashboardView month={readMonth(month)} />
    </PageShell>
  );
}
