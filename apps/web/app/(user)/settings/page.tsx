import type { Metadata } from 'next';
import { LogoutButton } from '@/components/auth/logout-button';
import { PageShell } from '@/components/layout/page-shell';
import { Card } from '@/components/ui/card';

export const metadata: Metadata = { title: 'ตั้งค่า' };

/** ออกจากระบบอยู่ที่นี่ตั้งแต่ Phase 3 / ผูก LINE มาใน Phase 7 (spec v2.38) */
export default function SettingsPage() {
  return (
    <PageShell title="ตั้งค่า" width="list" back={{ href: '/home', icon: 'back' }}>
      <Card role="region" aria-label="แจ้งเตือนผ่าน LINE">
        <h2 className="font-heading text-xl font-semibold">แจ้งเตือนผ่าน LINE</h2>
        <p className="text-sm text-ink-secondary">เปิดให้ใช้เร็วๆ นี้</p>
      </Card>
      <LogoutButton />
    </PageShell>
  );
}
