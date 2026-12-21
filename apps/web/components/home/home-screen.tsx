'use client';

import { useHomeBadges } from '@/lib/api/dashboard';
import { NAV_ITEMS } from '@/lib/nav-items';
import { FabAdd } from './fab-add';
import { HomeTile } from './home-tile';
import { ProfileCard } from './profile-card';

/**
 * Home (spec ข้อ 10 Home, session-guide 6.4) มือถือ: header + ตาราง 4×2 / desktop: กลางจอ ≤ 1024 px ไอคอน 8×1
 * ไอคอนเป็นลิงก์ธรรมดา กดได้ทันทีไม่ต้องรอ header หรือ badge โหลด
 * ระยะแนวตั้งตาม design-system 1.6 (ยืนยัน 21 Dec 2026)
 */
export function HomeScreen() {
  const badges = useHomeBadges();
  const countOf = { slips: badges.data?.pendingReceipts, recurring: badges.data?.overdueRecurring };
  return (
    <div className="min-h-dvh bg-navy-800 bg-[url(/home/bg-mobile.svg)] bg-cover bg-center md:bg-[url(/home/bg-desktop.svg)]">
      <main className="mx-auto flex min-h-dvh max-w-5xl flex-col pt-[calc(env(safe-area-inset-top)+48px)] pr-[calc(env(safe-area-inset-right)+16px)] pb-24 pl-[calc(env(safe-area-inset-left)+16px)] md:justify-center md:px-6 md:py-24">
        <h1 className="sr-only">หน้าหลัก</h1>
        <ProfileCard />
        <nav aria-label="เมนูหลัก" className="mt-8 md:mt-14">
          <ul className="grid grid-cols-4 gap-x-1 gap-y-5 md:grid-cols-8 md:gap-x-0">
            {NAV_ITEMS.map((item) => (
              <li key={item.href} className="flex justify-center">
                <HomeTile item={item} badgeCount={item.badge ? (countOf[item.badge] ?? 0) : 0} />
              </li>
            ))}
          </ul>
        </nav>
      </main>
      <FabAdd onDark />
    </div>
  );
}
