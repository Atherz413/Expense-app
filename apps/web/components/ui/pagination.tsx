import Link from 'next/link';

type PaginationProps = { page: number; totalPages: number; hrefOf: (page: number) => string };

/** ปุ่มไม่เอียง ขอบ 2 เงา 2 px Kanit 12 (design-system 8.1 #15) / ใช้ไม่ได้ → ซ่อน / มีหน้าเดียวไม่แสดง */
const pageButton =
  'inline-flex min-h-11 items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink';
const pageFace =
  'rounded-md border-2 border-ink bg-card px-3 py-1 font-heading text-xs font-semibold shadow-hard-xs active:translate-[2px] active:shadow-none';

export function Pagination({ page, totalPages, hrefOf }: PaginationProps) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="แบ่งหน้า" className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 pt-1">
      <div>
        {page > 1 && (
          <Link href={hrefOf(page - 1)} className={pageButton}>
            <span className={pageFace}>‹ ก่อนหน้า</span>
          </Link>
        )}
      </div>
      <span className="text-xs tabular-nums">
        หน้า {page} จาก {totalPages}
      </span>
      <div className="justify-self-end">
        {page < totalPages && (
          <Link href={hrefOf(page + 1)} className={pageButton}>
            <span className={pageFace}>ถัดไป ›</span>
          </Link>
        )}
      </div>
    </nav>
  );
}
