import Link from 'next/link';
import type { NavItem } from '@/lib/nav-items';
import { cn } from '@/lib/utils';

/** ทรงหยักของ tile และ badge (design-system 3.1 #4, 1.6) ค่าที่ไม่เก็บเป็น token อยู่ที่นี่ที่เดียว */
const TILE_SHAPE = '[clip-path:polygon(6%_0,100%_4%,94%_100%,0_96%)]';
const BADGE_SHAPE = '[clip-path:polygon(10%_10%,84%_0,100%_25%,89%_90%,21%_100%,0_75%)]';

/** เกิน 99 แสดง "99+" (spec v2.38) */
export const badgeText = (count: number) => (count > 99 ? '99+' : String(count));

/** ไอคอนบน Home (design-system 3.1, 3.2, 6.1) */
export function HomeTile({ item, badgeCount = 0 }: { item: NavItem; badgeCount?: number }) {
  const Icon = item.icon;
  const badgeTone = item.badge === 'recurring' ? 'bg-danger-vivid' : 'bg-warning-vivid';
  return (
    <Link
      href={item.href}
      aria-label={badgeCount > 0 ? `${item.label} (${badgeText(badgeCount)})` : item.label}
      className="group relative isolate flex flex-col items-center gap-1.5 outline-none select-none [-webkit-tap-highlight-color:transparent]"
    >
      {/* 3.2: กล่อง teal เอียงด้านหลัง เฉพาะตอนกดค้าง / focus ด้วยคีย์บอร์ด */}
      <span
        aria-hidden
        className="absolute -inset-x-1 -inset-y-1.5 -z-10 hidden -rotate-4 -skew-x-10 border-3 border-ink bg-teal group-focus-visible:block group-active:block"
      />
      {/* box-shadow ใช้กับ clip-path ไม่ได้ จึงวาด 3 ชั้น: เงา ขอบ พื้น */}
      <span className="relative block size-18 group-active:translate-1 md:size-24">
        <span
          aria-hidden
          className={cn('absolute inset-0 translate-1 bg-ink group-active:hidden', TILE_SHAPE)}
        />
        <span aria-hidden className={cn('absolute inset-0 bg-ink', TILE_SHAPE)} />
        <span aria-hidden className={cn('absolute inset-[3px] bg-paper', TILE_SHAPE)} />
        {/* 6.1: ไอคอน 2 ชั้น teal เลื่อนลงขวา 3 px / navy ด้านหน้า */}
        <span aria-hidden className="absolute inset-0 grid place-items-center">
          <Icon
            className="col-start-1 row-start-1 size-9 translate-[3px] text-teal md:size-11"
            strokeWidth={2.5}
          />
          <Icon className="col-start-1 row-start-1 size-9 text-ink md:size-11" strokeWidth={2.5} />
        </span>
        {badgeCount > 0 && (
          <span aria-hidden className="absolute -top-2 -right-2 rotate-8">
            <span
              className={cn(
                'relative grid h-5 min-w-5 place-items-center bg-ink px-1',
                BADGE_SHAPE,
              )}
            >
              <span className={cn('absolute inset-[2.5px]', badgeTone, BADGE_SHAPE)} />
              <span className="relative font-heading text-xs leading-none font-semibold text-ink">
                {badgeText(badgeCount)}
              </span>
            </span>
          </span>
        )}
      </span>
      {/* 2.2 #1: Bangers ตัวใหญ่ เว้น 1 px เอียง −10° ตัว paper ขอบ navy 5 px */}
      <span className="inline-block -skew-x-10 font-display text-base leading-none tracking-[1px] whitespace-nowrap text-paper uppercase text-outline-ink md:text-lg">
        {item.label}
      </span>
    </Link>
  );
}
