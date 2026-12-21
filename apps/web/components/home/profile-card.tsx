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

/**
 * การ์ด header ของ Home (spec ข้อ 10 Home, design-system 1.6) แยกจากหน้า Home (session-guide 6.5 #4)
 * ใช้ยอดชุดเดียวกับ Dashboard widget A (เดือนปัจจุบัน) / โหลดไม่สำเร็จไม่ขึ้น error ทั้งหน้า
 * เอียง "ซ้ายสูงกว่าขวา" = skewY(+4°) ใน CSS (design-system 1.6 ทิศเอียง) ข้อความตั้งตรง
 */
export function ProfileCard() {
  const summary = useMonthSummary(currentMonthInBangkok());
  const state: HeaderState = summary.isPending
    ? { kind: 'loading' }
    : summary.data
      ? getSpendingStatus(summary.data.expense, summary.data.income)
      : { kind: 'error' };

  return (
    <section
      aria-label="สรุปรายจ่ายเดือนนี้"
      className="relative skew-y-4 border-3 border-paper bg-ink shadow-hard-lg"
    >
      <CornerMarks />
      <div className="flex -skew-y-4 items-center gap-4 px-4 py-5 md:gap-8 md:px-10 md:py-12">
        <Link
          href={SETTINGS_PATH}
          aria-label="ตั้งค่า"
          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper"
        >
          <Mascot mood={MOOD[state.kind]} />
        </Link>
        <div className="min-w-0 flex-1 text-paper">
          {/* design-system 2.2 #4 วันที่ Kanit 600 20 px */}
          <p className="font-heading text-xl leading-[1.3] font-semibold">
            {formatDate(todayInBangkok())}
          </p>
          <HeaderBody state={state} />
        </div>
      </div>
    </section>
  );
}

function HeaderBody({ state }: { state: HeaderState }) {
  switch (state.kind) {
    case 'loading':
      return (
        <div role="status" aria-label="กำลังโหลดยอด" className="mt-2.5">
          <SpendingBarSkeleton />
          <div aria-hidden className="mt-3 h-3.5 w-30 animate-pulse bg-primary" />
        </div>
      );
    case 'error':
      return <p className="mt-2 font-heading text-base font-semibold">ใช้ไป —</p>;
    case 'noIncome':
      return (
        <>
          <p className="mt-2 font-heading text-base font-semibold tabular-nums">
            ใช้ไป {formatBarNumber(state.expense)}
          </p>
          {/* บนพื้นเข้มใช้ paper (ink-muted ไม่ผ่าน contrast) */}
          <p className="text-[13px] leading-normal">ยังไม่มีรายรับเดือนนี้</p>
        </>
      );
    default:
      return (
        <>
          <div className="mt-2.5">
            <SpendingBar status={state} />
          </div>
          {/* design-system 2.2 #5 ตัวเลขหลอด Kanit 600 16 px */}
          <p className="mt-2 font-heading text-base font-semibold tabular-nums">
            {formatBarNumber(state.expense)} / {formatBarNumber(state.income)}
            {state.kind === 'over' && <span className="sr-only"> ใช้เกินรายรับ</span>}
          </p>
        </>
      );
  }
}

/** ของตกแต่งมุมขวาบน + ซ้ายล่าง (design-system 1.6) กดไม่ได้ */
function CornerMarks() {
  return (
    <>
      <svg
        aria-hidden
        viewBox="0 0 16 12"
        className="absolute top-2.5 right-3 w-4 -skew-y-4 md:w-6"
        fill="none"
      >
        <path
          d="M1.5 1.5L14.5 2.3L14 10.3"
          className="stroke-primary"
          strokeWidth={2.5}
          strokeLinecap="square"
        />
      </svg>
      <svg
        aria-hidden
        viewBox="0 0 10 28"
        className="absolute bottom-3 left-2.5 w-2.5 -skew-y-4 md:w-3.5"
        fill="none"
      >
        <path
          d="M1.5 1.5L1.8 17.5L8.8 26.5"
          className="stroke-primary"
          strokeWidth={2.5}
          strokeLinecap="square"
        />
      </svg>
    </>
  );
}
