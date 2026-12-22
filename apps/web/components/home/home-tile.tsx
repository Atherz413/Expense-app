import Link from 'next/link';
import type { NavItem } from '@/lib/nav-items';
import { cn } from '@/lib/utils';

/** เกิน 99 แสดง "99+" (spec v2.38) */
export const badgeText = (count: number) => (count > 99 ? '99+' : String(count));

/** ทรงหกเหลี่ยมของ badge ในกรอบ 24 × 24 (design-system 8.4 #10) */
const BADGE_POINTS = '5,1 20,2 23,12 17,22 3,22 1,12';

/**
 * ไอคอนบน Home (design-system 3.2, 6.1, 8.4 #7–#8): tile แต่ละอันทรงไม่ซ้ำกัน (item.shape กรอบ 60 × 58)
 * วาด 66 × 62 (desktop 96 × 90) ขอบ 2.5 เงาเลื่อน 4 / 5 / ไอคอน 32 เส้น 2.4 หมุน −3° เงา teal 2.5
 */
export function HomeTile({ item, badgeCount = 0 }: { item: NavItem; badgeCount?: number }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-label={badgeCount > 0 ? `${item.label} (${badgeText(badgeCount)})` : item.label}
      className="group relative isolate flex flex-col items-center gap-1 outline-none select-none [-webkit-tap-highlight-color:transparent]"
    >
      {/* 3.2: กล่อง teal เอียงด้านหลัง เฉพาะตอนกดค้าง / focus ด้วยคีย์บอร์ด */}
      <span
        aria-hidden
        className="absolute -inset-x-1 -inset-y-1.5 -z-10 hidden -rotate-4 -skew-x-10 border-3 border-ink bg-teal group-focus-visible:block group-active:block"
      />
      <span className="relative flex h-[62px] w-[66px] items-center justify-center md:h-[90px] md:w-24">
        <svg
          aria-hidden
          viewBox="0 0 60 58"
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          <polygon points={item.shape} transform="translate(4,5)" className="fill-ink" />
          <polygon
            points={item.shape}
            strokeWidth={2.5}
            strokeLinejoin="miter"
            className="fill-card stroke-ink group-active:translate-1"
          />
        </svg>
        <span
          aria-hidden
          className="relative grid -rotate-3 place-items-center group-active:translate-1"
        >
          <Icon
            className="col-start-1 row-start-1 size-8 translate-[2.5px] text-teal md:size-11"
            strokeWidth={2.4}
          />
          {/* relative: ไอคอนเงามี transform จึงถูกวาดทับไอคอนที่ไม่ได้ position — ต้อง position ตัวหลักด้วยให้อยู่บน (ตาม Stitch) */}
          <Icon
            className="relative col-start-1 row-start-1 size-8 text-ink md:size-11"
            strokeWidth={2.4}
          />
        </span>
        {badgeCount > 0 && (
          <span
            aria-hidden
            className="absolute -top-1 -right-1 z-20 grid size-6 place-items-center font-heading text-xs leading-none font-bold text-ink"
          >
            <svg viewBox="0 0 24 24" className="absolute inset-0 size-full overflow-visible">
              <polygon points={BADGE_POINTS} transform="translate(1.5,2)" className="fill-ink" />
              <polygon
                points={BADGE_POINTS}
                strokeWidth={2}
                strokeLinejoin="miter"
                className={cn(
                  'stroke-ink',
                  item.badge === 'recurring' ? 'fill-danger-vivid' : 'fill-warning-vivid',
                )}
              />
            </svg>
            <span className="relative">{badgeText(badgeCount)}</span>
          </span>
        )}
      </span>
      {/* 8.4 #8: Bangers 14 / 16 ระยะ 0.8 ตัวเอียง ขอบตัวอักษรด้วยเงา */}
      <span className="font-display text-home-label tracking-[0.8px] whitespace-nowrap text-paper uppercase italic text-comic-outline md:text-lg">
        {item.label}
      </span>
    </Link>
  );
}
