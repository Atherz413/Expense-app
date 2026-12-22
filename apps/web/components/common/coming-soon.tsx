import { Hourglass } from 'lucide-react';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from './empty-state';

/** หน้าที่ยังไม่ได้ทำ ไอคอนบน Home ยังกดได้และไม่เจอ 404 (spec v2.38 ข้อ 10 Home) */
export function ComingSoon({ description }: { description: string }) {
  return (
    <EmptyState
      icon={Hourglass}
      title="เปิดให้ใช้เร็วๆ นี้"
      description={description}
      action={
        <ButtonLink variant="secondary" href="/home">
          กลับหน้าหลัก
        </ButtonLink>
      }
    />
  );
}
