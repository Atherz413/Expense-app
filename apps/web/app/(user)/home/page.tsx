import { TemporaryAccountPage } from '@/components/auth/temporary-account-page';
import { ButtonLink } from '@/components/ui/button';

// ทางเข้าชั่วคราวจนกว่าจะมีตารางไอคอนใน Phase 3
const LINKS = [
  { href: '/history', label: 'ประวัติรายการ' },
  { href: '/categories', label: 'หมวด' },
  { href: '/channels', label: 'ช่องทางจ่าย' },
];

export default function HomePage() {
  return (
    <TemporaryAccountPage title="หน้าหลัก (ชั่วคราว)">
      <ButtonLink href="/record">บันทึกรายการ</ButtonLink>
      {LINKS.map((link) => (
        <ButtonLink key={link.href} href={link.href} variant="secondary">
          {link.label}
        </ButtonLink>
      ))}
    </TemporaryAccountPage>
  );
}
