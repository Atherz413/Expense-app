import type { LucideIcon } from 'lucide-react';

/** ไอคอนในกล่องเหนือหัวข้อของ empty และ error state (design-system ข้อ 5.4) */
export const IconBox = ({ icon: Icon }: { icon: LucideIcon }) => (
  <span
    aria-hidden
    className="flex size-16 items-center justify-center rounded-md border-2 border-ink bg-card shadow-hard-sm"
  >
    <Icon className="size-8" />
  </span>
);
