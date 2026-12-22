import { TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { IconBox } from '@/components/common/icon-box';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type WidgetCardProps = {
  title: string;
  /** "ดูทั้งหมด" ชิดขวาบน Kanit 12 ขีดเส้นใต้ (design-system 5.3 #5) */
  viewAllHref?: string;
  /** โหลดอยู่: หัวการ์ดเป็น skeleton ด้วย (Stitch Dashboard — Loading) */
  loading?: boolean;
  /** ระยะระหว่างส่วนในการ์ด: 12 ปกติ / 8 สำหรับรายการล่าสุด (Stitch) */
  gap?: 'md' | 'sm';
  className?: string;
  children: ReactNode;
};

/** การ์ด widget: ขอบ 2 เงา 3 padding 16 หัวการ์ด Kanit 600 18 / 24 (design-system 8.1 #6) */
export function WidgetCard({
  title,
  viewAllHref,
  loading = false,
  gap = 'md',
  className,
  children,
}: WidgetCardProps) {
  return (
    <Card
      role="region"
      aria-label={title}
      aria-busy={loading || undefined}
      className={cn('flex min-w-0 flex-col', gap === 'md' ? 'gap-3' : 'gap-2', className)}
    >
      {loading ? (
        <Loading className={cn('flex flex-col', gap === 'md' ? 'gap-3' : 'gap-2')}>
          <Skeleton className="h-5 w-32" />
          {children}
        </Loading>
      ) : (
        <>
          <div className={cn('flex items-center justify-between gap-3', gap === 'sm' && 'pb-1')}>
            <h2 className="font-heading text-headline font-semibold">{title}</h2>
            {viewAllHref && <ViewAllLink href={viewAllHref} />}
          </div>
          {children}
        </>
      )}
    </Card>
  );
}

function ViewAllLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="relative shrink-0 font-heading text-xs font-medium text-primary underline underline-offset-2 after:absolute after:-inset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      ดูทั้งหมด
    </Link>
  );
}

/**
 * error ในการ์ดของตัวเอง widget อื่นใช้ต่อได้ (design-system 5.4 #2, 8.1 #14)
 * เส้นคั่นบน py 12 / กล่องไอคอน 48 / หัวข้อ Kanit 16 / บอกว่า widget ไหนโหลดไม่ได้
 */
export function WidgetError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 border-t border-border py-3 text-center"
    >
      <IconBox icon={TriangleAlert} tone="alert" />
      <div className="flex max-w-xs flex-col gap-1">
        <p className="font-heading text-title font-semibold">โหลดข้อมูลไม่สำเร็จ</p>
        <p className="text-sm text-pretty text-ink-secondary">ไม่สามารถดึงข้อมูล{what}ได้</p>
      </div>
      <Button variant="secondary" onClick={onRetry}>
        ลองใหม่
      </Button>
    </div>
  );
}

/** ไม่มีข้อมูล: ข้อความกลาง คั่นด้วยเส้นบน py 12 (Stitch Dashboard — Mixed widget C) */
export const WidgetEmpty = ({ children }: { children: string }) => (
  <p className="border-t border-border py-3 text-center text-sm text-pretty text-ink-secondary">
    {children}
  </p>
);

/** แถว skeleton: ชื่อ + ยอด (+ บรรทัดรอง) */
export function WidgetRowsSkeleton({ rows, detailed }: { rows: number; detailed?: boolean }) {
  return (
    <div aria-hidden className="flex flex-col divide-y divide-border">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center justify-between gap-4 py-2">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-24" />
            {detailed && <Skeleton className="h-3 w-36" />}
          </div>
          <Skeleton className="h-5 w-20" />
        </div>
      ))}
    </div>
  );
}
