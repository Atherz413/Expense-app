import { Plus } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/** ทรงหยัก 6 มุม ปุ่มเดียวในแอปที่มี 6 มุม (design-system 1.6 ค่าที่ยืนยัน 21 Dec 2026, 3.1 #4) */
const ADD_SHAPE =
  '[clip-path:polygon(6.3%_13.2%,96.9%_0,100%_20.8%,90.6%_90.6%,0.8%_100%,0_75.5%)]';

/**
 * ปุ่มบันทึกด่วนลอย "ADD" บน Home และสรุปภาพรวม (spec ข้อ 10) ป้ายเป็น English (ข้อ 11.1)
 * ขวา 16 px / ล่าง 16 px + safe area (design-system 4.1 #9)
 */
export function FabAdd({ href = '/record', onDark = false }: { href?: string; onDark?: boolean }) {
  return (
    <div className="fixed right-[calc(env(safe-area-inset-right)+16px)] bottom-[calc(env(safe-area-inset-bottom)+16px)] z-20 flex items-center">
      {/* เส้นสีขาวมองเห็นแค่บนพื้นเข้มของ Home */}
      {onDark && <SpeedLines />}
      <Link
        href={href}
        aria-label="ADD บันทึกรายการ"
        className="group relative block h-13 w-32 outline-none select-none [-webkit-tap-highlight-color:transparent]"
      >
        <span
          aria-hidden
          className={cn('absolute inset-0 translate-1 bg-ink group-active:hidden', ADD_SHAPE)}
        />
        <span className="absolute inset-0 group-active:translate-1">
          <span aria-hidden className={cn('absolute inset-0 bg-ink', ADD_SHAPE)} />
          <span aria-hidden className={cn('absolute inset-[3px] bg-paper', ADD_SHAPE)} />
          <span className="relative flex h-full items-center justify-center gap-1 font-display text-[22px] leading-none tracking-[1px] text-ink">
            <Plus aria-hidden className="size-4" strokeWidth={4} />
            ADD
          </span>
        </span>
        {/* design-system 3.2: เส้น focus เฉพาะคีย์บอร์ด */}
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-1 hidden outline-2 outline-offset-2 outline-ink group-focus-visible:block"
        />
      </Link>
    </div>
  );
}

/**
 * ของตกแต่งด้านซ้ายปุ่ม (design-system 1.6) กดไม่ได้
 * 🔍 รีวิว: แสดงเฉพาะบน Home — บนสรุปภาพรวม (พื้น paper) เส้นขาวมองไม่เห็นจึงไม่ใส่
 */
function SpeedLines() {
  return (
    <svg aria-hidden viewBox="0 0 36 42" className="mr-1 w-9 shrink-0" fill="none">
      <path
        d="M1 10L31 0L20 8L1 10ZM8 20L33 15L24 21L8 20ZM18 30L32 28L29 32L18 30Z"
        className="fill-paper"
      />
      <path d="M0 30L14 26L10 30H0ZM21 38L35 36L32 40L21 38Z" className="fill-primary" />
    </svg>
  );
}
