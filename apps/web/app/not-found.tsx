import { SearchX } from 'lucide-react';
import type { Metadata } from 'next';
import { EmptyState } from '@/components/common/empty-state';
import { ButtonLink } from '@/components/ui/button';

export const metadata: Metadata = { title: 'ไม่พบหน้านี้' };

/** URL ที่ไม่มีหน้า (spec ข้อ 11.1, design-system 8.1 #17) ผู้ที่ยังไม่ login ถูกพาไปหน้า login ก่อนถึงหน้านี้ */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-120 flex-col px-4 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <EmptyState
        icon={SearchX}
        title="ไม่พบหน้านี้"
        description="ลิงก์อาจไม่ถูกต้อง หรือหน้านี้ถูกลบไปแล้ว"
        action={
          <ButtonLink href="/" className="w-full">
            กลับหน้าแรก
          </ButtonLink>
        }
      />
    </main>
  );
}
