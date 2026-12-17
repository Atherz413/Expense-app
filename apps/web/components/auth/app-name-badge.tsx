import { APP_NAME } from '@/lib/app-name';

export function AppNameBadge() {
  return (
    <span className="inline-block -skew-x-8 rounded-md bg-ink px-6 py-1.5 font-display text-xl tracking-wider text-paper">
      <span className="inline-block skew-x-8">{APP_NAME}</span>
    </span>
  );
}
