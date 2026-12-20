import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { Card } from './card';

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn('h-4 animate-pulse rounded-sm bg-muted', className)} />
);

/** ครอบ skeleton ของทั้งส่วน ให้ screen reader รู้ว่ากำลังโหลด */
export const Loading = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div role="status" aria-label="กำลังโหลด" className={className}>
    {children}
  </div>
);

const NAME_WIDTHS = ['w-24', 'w-32', 'w-40', 'w-28', 'w-20'];

/** การ์ดรายการที่ยังไม่มีข้อมูล สูงเท่าแถวจริง หน้าจึงไม่กระโดดตอนข้อมูลมา */
export function ListCardSkeleton({ rows, detailed }: { rows: number; detailed?: boolean }) {
  return (
    <Card className="divide-y divide-border p-0">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex min-h-12 items-center justify-between gap-4 px-4 py-3">
          <div className="flex flex-col gap-2">
            <Skeleton className={NAME_WIDTHS[index % NAME_WIDTHS.length]} />
            {detailed && <Skeleton className="h-3 w-36" />}
          </div>
          <Skeleton className={detailed ? 'w-20' : 'w-5'} />
        </div>
      ))}
    </Card>
  );
}
