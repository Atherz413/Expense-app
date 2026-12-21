'use client';

import { currentMonthInBangkok, formatDate, todayInBangkok } from '@expense/shared';
import Link from 'next/link';
import { useMonthSummary } from '@/lib/api/dashboard';
import { SETTINGS_PATH } from '@/lib/nav-items';
import { formatBarNumber, getSpendingStatus, type SpendingStatus } from '@/lib/spending-status';
import { Mascot, type MascotMood } from './mascot';
import { SpendingBar, SpendingBarSkeleton } from './spending-bar';

type HeaderState = SpendingStatus | { kind: 'loading' } | { kind: 'error' };

const MOOD: Record<HeaderState['kind'], MascotMood> = {
  normal: 'happy',
  near: 'worried',
  over: 'shocked',
  noIncome: 'dazed',
  loading: 'loading',
  error: 'error',
};

/** ทรงตัดมุมบนขวาและล่างซ้ายของ Stitch ในกรอบ 328 × 142 (design-system 8.4 #2) */
const CARD_POINTS = '2,2 312,13 326,28 323,138 22,128 2,106';

/**
 * การ์ด header ของ Home (spec ข้อ 10 Home) แยกจากหน้า Home (session-guide 6.5 #4)
 * ใช้ยอดชุดเดียวกับ Dashboard widget A (เดือนปัจจุบัน) / โหลดไม่สำเร็จไม่ขึ้น error ทั้งหน้า
 * ไม่เอียง / desktop กว้างไม่เกิน 480 px (design-system 8.4 #2)
 */
export function ProfileCard() {
  const summary = useMonthSummary(currentMonthInBangkok());
  const state: HeaderState = summary.isPending
    ? { kind: 'loading' }
    : summary.data
      ? getSpendingStatus(summary.data.expense, summary.data.income)
      : { kind: 'error' };

  return (
    <section aria-label="สรุปรายจ่ายเดือนนี้" className="relative w-full p-4 md:mx-auto md:max-w-120">
      <svg
        aria-hidden
        viewBox="0 0 328 142"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full overflow-visible"
      >
        <polygon points={CARD_POINTS} transform="translate(4,5)" className="fill-ink" />
        <polygon
          points={CARD_POINTS}
          strokeWidth={3}
          strokeLinejoin="miter"
          className="fill-ink stroke-paper"
        />
        <polyline
          points="298,20 317,21 316,36"
          fill="none"
          strokeWidth={2}
          className="stroke-primary"
        />
        <polyline
          points="9,88 9,102 22,116"
          fill="none"
          strokeWidth={2}
          className="stroke-primary"
        />
      </svg>
      <div className="relative flex items-center gap-4 py-1">
        <Link
          href={SETTINGS_PATH}
          aria-label="ตั้งค่า"
          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
        >
          <Mascot mood={MOOD[state.kind]} />
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-3 text-paper">
          {/* design-system 8.4 #4: วันที่ Kanit bold 20 */}
          <p className="font-heading text-headline-lg leading-none font-bold tabular-nums">
            {formatDate(todayInBangkok())}
          </p>
          <HeaderBody state={state} />
        </div>
      </div>
    </section>
  );
}

const FIGURE = 'font-heading text-title leading-none font-semibold tabular-nums';

function HeaderBody({ state }: { state: HeaderState }) {
  switch (state.kind) {
    case 'loading':
      return (
        <div role="status" aria-label="กำลังโหลดยอด" className="flex flex-col gap-3">
          <SpendingBarSkeleton />
          <div aria-hidden className="h-3 w-32 animate-pulse rounded-md bg-primary" />
        </div>
      );
    case 'error':
      return <p className={FIGURE}>ใช้ไป —</p>;
    case 'noIncome':
      // Stitch: ระยะ 8 + บรรทัดยอดเว้นบน 4
      return (
        <div className="-mt-1 flex flex-col gap-2">
          <p className={`${FIGURE} pt-1`}>ใช้ไป {formatBarNumber(state.expense)}</p>
          {/* บนพื้นเข้มใช้ paper (ink-muted ไม่ผ่าน contrast) */}
          <p className="text-xs leading-none">ยังไม่มีรายรับเดือนนี้</p>
        </div>
      );
    default:
      return (
        <>
          <SpendingBar status={state} />
          <p className={FIGURE}>
            {formatBarNumber(state.expense)} / {formatBarNumber(state.income)}
            {state.kind === 'over' && <span className="sr-only"> ใช้เกินรายรับ</span>}
          </p>
        </>
      );
  }
}
