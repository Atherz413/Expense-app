import Link from 'next/link';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Card } from './card';

export const ListCard = ({ children }: { children: ReactNode }) => (
  <Card className="p-0">
    <ul className="divide-y divide-border">{children}</ul>
  </Card>
);

type ListRowProps = {
  children: ReactNode;
  /** แตะทั้งแถวแล้วไปหน้านี้ หรือเรียก onPress ไม่ใส่ทั้งคู่ = แตะไม่ได้ */
  href?: string;
  onPress?: () => void;
  menu?: ReactNode;
};

/** แถวในการ์ดรายการ (design-system ข้อ 5.3 #2, #4) */
export function ListRow({ children, href, onPress, menu }: ListRowProps) {
  const rowClass = 'flex min-h-12 min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left';
  const pressableClass = cn(
    rowClass,
    'cursor-pointer active:bg-accent',
    'focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink',
  );
  return (
    <li className="flex items-center gap-1 pr-1">
      {href ? (
        <Link href={href} className={pressableClass}>
          {children}
        </Link>
      ) : onPress ? (
        <button type="button" onClick={onPress} className={pressableClass}>
          {children}
        </button>
      ) : (
        <div className={rowClass}>{children}</div>
      )}
      {menu}
    </li>
  );
}
