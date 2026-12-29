import { ArrowLeft, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { ButtonLink } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * ความกว้างบน desktop กำหนดที่นี่ที่เดียว (design-system ข้อ 4.1 #3)
 * 160 = 640 px (หน้ารายการ), 120 = 480 px (ฟอร์ม), 5xl = 1024 px (สรุปภาพรวม)
 */
const WIDTH_CLASS = { list: 'md:max-w-160', form: 'md:max-w-120', wide: 'md:max-w-5xl' };

const BACK = {
  back: { label: 'กลับ', Icon: ArrowLeft },
  close: { label: 'ปิด', Icon: X },
};

type PageShellProps = {
  title: string;
  width: keyof typeof WIDTH_CLASS;
  /** หน้าแม่ที่กำหนดตายตัว ไม่ใช่ประวัติของเบราว์เซอร์ (session-guide ข้อ 6.4) ยกเว้น /record ที่กลับหน้าที่กดเข้ามา / ไม่ใส่ = ไม่มีปุ่ม (หน้าแรกของ ADMIN) */
  back?: { href: string; icon: keyof typeof BACK };
  children: ReactNode;
};

/** โครงของทุกหน้าข้อมูล: header ติดบน + เนื้อหากลางจอ (design-system ข้อ 5.3 #1) */
export function PageShell({ title, width, back, children }: PageShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b-2 border-ink bg-background pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
        {/* design-system 8.1 #2 #3: px 16 / py 12 + ปุ่ม 44 / ชื่อหน้า Kanit 600 18 ในกล่องเอียง −12° */}
        <div className="mx-auto grid max-w-5xl grid-cols-[44px_1fr_44px] items-center px-4 py-3">
          {back ? <BackLink {...back} /> : <span aria-hidden />}
          <div className="-skew-x-12 justify-self-center rounded-md border-2 border-ink bg-ink px-4 py-1 text-paper">
            <h1 className="skew-x-12 font-heading text-headline font-semibold">{title}</h1>
          </div>
        </div>
      </header>
      <main
        className={cn(
          // design-system 8.1 #4: py 16 ระหว่างส่วน 16
          'mx-auto flex w-full min-w-0 flex-1 flex-col gap-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+16px)]',
          'pr-[calc(env(safe-area-inset-right)+16px)] pl-[calc(env(safe-area-inset-left)+16px)]',
          'md:pr-[calc(env(safe-area-inset-right)+24px)] md:pl-[calc(env(safe-area-inset-left)+24px)]',
          WIDTH_CLASS[width],
        )}
      >
        {children}
      </main>
    </div>
  );
}

function BackLink({ href, icon }: { href: string; icon: keyof typeof BACK }) {
  const { label, Icon } = BACK[icon];
  return (
    <ButtonLink variant="icon" href={href} aria-label={label}>
      <Icon aria-hidden className="size-5" />
    </ButtonLink>
  );
}

/** ปุ่มหลักของฟอร์ม: มือถือติดล่างจอ desktop ต่อท้ายฟอร์ม (design-system ข้อ 4.1 #12) */
export function FormFooter({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-auto -mb-[calc(env(safe-area-inset-bottom)+16px)] flex flex-col gap-3 border-t-2 border-ink bg-background px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+16px)] md:static md:mx-0 md:mt-2 md:mb-0 md:border-0 md:p-0">
      {children}
    </div>
  );
}
