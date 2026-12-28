import type { Metadata } from 'next';
import { LogoutButton } from '@/components/auth/logout-button';
import { PageShell } from '@/components/layout/page-shell';
import { LineCard } from '@/components/settings/line-card';

export const metadata: Metadata = { title: 'ตั้งค่า' };

export default function SettingsPage() {
  return (
    <PageShell title="ตั้งค่า" width="list" back={{ href: '/home', icon: 'back' }}>
      <LineCard />
      {/* มือถืออยู่ท้ายจอตามแบบ / desktop ต่อท้ายการ์ด เหมือนปุ่มท้ายฟอร์ม (design-system ข้อ 4.1 #12) */}
      <div className="mt-auto flex flex-col pt-3 md:mt-0">
        <LogoutButton />
      </div>
    </PageShell>
  );
}
