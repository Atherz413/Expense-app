import { APP_NAME } from '@/lib/app-name';

/** Kanit เพราะ Bangers ไม่มีอักษรไทย (design-system 2.1) */
export function AppNameBadge() {
  return (
    <span className="inline-block -skew-x-8 rounded-md bg-ink px-6 py-1.5 font-heading text-xl font-semibold text-paper">
      <span className="inline-block skew-x-8">{APP_NAME}</span>
    </span>
  );
}
