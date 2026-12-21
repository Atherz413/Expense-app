import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconBox } from './icon-box';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: string;
  action: ReactNode;
};

/**
 * ยังไม่มีข้อมูล หรือหาไม่เจอ พร้อมทางไปต่อ (design-system 5.4 #3, 8.1 #12)
 * ระยะ 16 py 24 / หัวข้อ Kanit 600 20 / 26 / คำอธิบาย 14 / 20 / ปุ่มกว้างสุด 320 px
 */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-4 py-6 text-center">
      <IconBox icon={icon} />
      <div className="flex max-w-xs flex-col gap-1">
        <h2 className="font-heading text-headline-lg font-semibold text-balance">{title}</h2>
        {description && <p className="text-sm text-pretty text-ink-secondary">{description}</p>}
      </div>
      <div className="flex w-full max-w-xs justify-center">{action}</div>
    </section>
  );
}
