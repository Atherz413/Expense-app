import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconBox } from './icon-box';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: string;
  action: ReactNode;
};

/** ยังไม่มีข้อมูล หรือหาไม่เจอ พร้อมทางไปต่อ (design-system ข้อ 5.4 #3) */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <section className="flex flex-1 flex-col items-center justify-center gap-4 py-8 text-center">
      <IconBox icon={icon} />
      <div>
        <h2 className="font-heading text-xl font-semibold">{title}</h2>
        {description && <p className="text-sm text-ink-secondary">{description}</p>}
      </div>
      {action}
    </section>
  );
}
