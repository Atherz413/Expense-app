import type { Metadata } from 'next';
import { AdminOverview } from '@/components/admin/admin-overview';
import { PageShell } from '@/components/layout/page-shell';

export const metadata: Metadata = { title: 'ภาพรวมระบบ' };

/** หน้าแรกของ ADMIN ไม่มีปุ่ม ← (session-guide ข้อ 6.4) */
export default function AdminPage() {
  return (
    <PageShell title="ภาพรวมระบบ" width="list">
      <AdminOverview />
    </PageShell>
  );
}
