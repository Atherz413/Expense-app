import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button, ButtonLink } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Loading, Skeleton } from '@/components/ui/skeleton';

type WidgetCardProps = {
  title: string;
  /** "ดูทั้งหมด" ชิดขวาบนเป็นปุ่มข้อความ (design-system ข้อ 5.3 #5) */
  viewAllHref?: string;
  children: ReactNode;
};

/** การ์ดเดียวกันของ widget A–E หัวการ์ดอยู่ในการ์ด */
export function WidgetCard({ title, viewAllHref, children }: WidgetCardProps) {
  return (
    <Card role="region" aria-label={title} className="flex min-w-0 flex-col gap-3">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 className="font-heading text-xl leading-[1.3] font-semibold">{title}</h2>
        {viewAllHref && (
          <ButtonLink variant="link" href={viewAllHref} className="-mr-1 shrink-0 text-sm">
            ดูทั้งหมด
          </ButtonLink>
        )}
      </div>
      {children}
    </Card>
  );
}

/** error ในการ์ดของตัวเอง widget อื่นใช้ต่อได้ (design-system ข้อ 5.4 #2) */
export function WidgetError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-2 text-center">
      <TriangleAlert aria-hidden className="size-8 text-destructive" />
      <div>
        <p className="font-heading text-lg font-semibold">โหลดข้อมูลไม่สำเร็จ</p>
        <p className="text-sm text-ink-secondary">ส่วนอื่นของหน้ายังใช้ได้ตามปกติ</p>
      </div>
      <Button variant="secondary" onClick={onRetry}>
        ลองใหม่
      </Button>
    </div>
  );
}

/** แถว skeleton สูงเท่าแถวจริง */
export function WidgetRowsSkeleton({ rows }: { rows: number }) {
  return (
    <Loading className="flex flex-col divide-y divide-border">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex min-h-12 items-center justify-between gap-4 py-3">
          <Skeleton className="w-28" />
          <Skeleton className="w-20" />
        </div>
      ))}
    </Loading>
  );
}

export const WidgetEmpty = ({ children }: { children: string }) => (
  <p className="py-2 text-sm text-ink-secondary">{children}</p>
);
