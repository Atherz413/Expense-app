import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ButtonLink } from './button';

type PaginationProps = { page: number; totalPages: number; hrefOf: (page: number) => string };

/** ปุ่มที่ใช้ไม่ได้ซ่อนไว้ ไม่ปิดใช้งาน และมีหน้าเดียวไม่แสดงเลย (design-system ข้อ 5.4 #6) */
export function Pagination({ page, totalPages, hrefOf }: PaginationProps) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="แบ่งหน้า" className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
      <div>
        {page > 1 && (
          <ButtonLink variant="secondary" href={hrefOf(page - 1)}>
            <ChevronLeft aria-hidden className="-ml-1 size-4" />
            ก่อนหน้า
          </ButtonLink>
        )}
      </div>
      <span className="text-sm tabular-nums">
        หน้า {page} จาก {totalPages}
      </span>
      <div className="justify-self-end">
        {page < totalPages && (
          <ButtonLink variant="secondary" href={hrefOf(page + 1)}>
            ถัดไป
            <ChevronRight aria-hidden className="-mr-1 size-4" />
          </ButtonLink>
        )}
      </div>
    </nav>
  );
}
