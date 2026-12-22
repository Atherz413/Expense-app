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
  /** card = แถวในการ์ดรายการ px 12 py 12 / widget = แถวใน widget ของสรุปภาพรวม py 8 ชิดขอบใน padding การ์ด */
  variant?: 'card' | 'widget';
  /** ให้เนื้อหาชิดบนเมื่อ menu สูงกว่าเนื้อหา */
  alignTop?: boolean;
};

const PADDING = { card: 'py-3 pl-3', widget: 'py-2' };
const MENU_GAP = { card: 'pr-3', widget: '' };

/** แถวรายการ (design-system 5.3 #2, 8.1 #8) */
export function ListRow({
  children,
  href,
  onPress,
  menu,
  variant = 'card',
  alignTop,
}: ListRowProps) {
  const rowClass = cn(
    'flex min-h-12 min-w-0 flex-1 gap-2 text-left',
    alignTop ? 'items-start' : 'items-center',
    PADDING[variant],
    !menu && variant === 'card' && 'pr-3',
  );
  const pressableClass = cn(
    rowClass,
    'cursor-pointer active:bg-accent',
    'focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink',
  );
  return (
    <li
      className={cn('flex min-w-0 gap-2', !alignTop && 'items-center', menu && MENU_GAP[variant])}
    >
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

/** ชื่อแถว Kanit 600 16 / 22 + บรรทัดรอง Plex 12 / 16 (ตัดบรรทัดได้ ไม่ตัดคำทิ้ง) */
export function RowText({ title, detail }: { title: ReactNode; detail?: ReactNode }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="font-heading text-title font-semibold break-words">{title}</span>
      {detail && <span className="text-xs break-words text-ink-secondary">{detail}</span>}
    </span>
  );
}
