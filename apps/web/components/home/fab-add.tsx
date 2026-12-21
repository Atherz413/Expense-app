import Link from 'next/link';

/** ทรง 6 มุมของ Stitch ในกรอบ 124 × 46 (design-system 8.4 #11) */
const ADD_POINTS = '6,10 116,2 121,12 109,41 1,45 0,32';

/**
 * ปุ่มบันทึกด่วนลอย "+ ADD" บน Home และสรุปภาพรวม (spec ข้อ 10) ป้ายเป็น English (ข้อ 11.1)
 * ขวา 16 / ล่าง 16 + safe area (design-system 4.1 #9) / onDark = Home: เส้นความเร็วขาว
 * บนสรุปภาพรวม: เส้นความเร็วพื้นขาวขอบกรมท่า (design-system 8.3 #7)
 */
export function FabAdd({ href = '/record', onDark = false }: { href?: string; onDark?: boolean }) {
  return (
    <div className="fixed right-[calc(env(safe-area-inset-right)+16px)] bottom-[calc(env(safe-area-inset-bottom)+16px)] z-20 flex items-center gap-2">
      {onDark ? <SpeedLinesOnDark /> : <SpeedLinesOnLight />}
      <Link
        href={href}
        aria-label="ADD บันทึกรายการ"
        className="group relative inline-flex h-[46px] min-w-[124px] items-center justify-center px-6 outline-none select-none [-webkit-tap-highlight-color:transparent] active:translate-1"
      >
        <svg
          aria-hidden
          viewBox="0 0 124 46"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          <polygon
            points={ADD_POINTS}
            transform="translate(4,5)"
            className="fill-ink group-active:hidden"
          />
          <polygon
            points={ADD_POINTS}
            strokeWidth={2.5}
            strokeLinejoin="miter"
            className="fill-card stroke-ink"
          />
        </svg>
        <span className="relative font-display text-home-fab tracking-[1px] text-ink italic">
          + ADD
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

/** Home (พื้นเข้ม): สามเหลี่ยมขาว + กรมท่าอ่อน ขนาด 32 × 24 */
function SpeedLinesOnDark() {
  return (
    <svg aria-hidden viewBox="0 0 36 44" className="h-6 w-8 shrink-0" fill="none">
      <polygon points="0,14 33,2 20,12" className="fill-paper" />
      <polygon points="5,25 34,18 22,26" className="fill-paper" />
      <polygon points="1,33 17,29 12,34" className="fill-primary" />
      <polygon points="16,36 33,32 28,38" className="fill-paper" />
      <polygon points="18,42 35,39 30,44" className="fill-primary" />
    </svg>
  );
}

/** สรุปภาพรวม (พื้นสว่าง): 3 เส้นพื้นขาวขอบกรมท่า 1.5 */
function SpeedLinesOnLight() {
  return (
    <svg aria-hidden viewBox="0 0 36 44" className="h-6 w-8 shrink-0" fill="none">
      {['1,14 33,3 20,13', '5,25 34,18 22,26', '12,37 33,32 26,39'].map((points) => (
        <polygon
          key={points}
          points={points}
          strokeWidth={1.5}
          strokeLinejoin="miter"
          className="fill-card stroke-ink"
        />
      ))}
    </svg>
  );
}
