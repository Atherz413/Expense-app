'use client';

import { useHomeBadges } from '@/lib/api/dashboard';
import { NAV_ITEMS } from '@/lib/nav-items';
import { FabAdd } from './fab-add';
import { HomeBackground } from './home-background';
import { HomeTile } from './home-tile';
import { ProfileCard } from './profile-card';

/**
 * Home (spec ข้อ 10 Home, session-guide 6.4) มือถือ: header + ตาราง 4×2 / desktop: กลางจอ ไอคอน 8×1
 * ไอคอนเป็นลิงก์ธรรมดา กดได้ทันทีไม่ต้องรอ header หรือ badge โหลด
 * ระยะตาม Stitch (design-system 8.4 #9): px 16 pt 8 / การ์ด → tile 16 + 4 / tile ห่าง 8 × 16
 */
export function HomeScreen() {
  const badges = useHomeBadges();
  const countOf = { slips: badges.data?.pendingReceipts, recurring: badges.data?.overdueRecurring };
  return (
    <div data-dark-page className="relative min-h-dvh overflow-hidden bg-ink">
      <HomeBackground />
      <main className="relative mx-auto flex min-h-dvh max-w-5xl flex-col gap-4 pt-[calc(env(safe-area-inset-top)+8px)] pr-[calc(env(safe-area-inset-right)+16px)] pb-28 pl-[calc(env(safe-area-inset-left)+16px)] md:justify-center md:gap-14 md:px-6 md:py-24">
        <h1 className="sr-only">หน้าหลัก</h1>
        <div className="px-1">
          <ProfileCard />
        </div>
        <nav aria-label="เมนูหลัก" className="px-1 pt-1">
          <ul className="grid grid-cols-4 gap-x-2 gap-y-4 md:grid-cols-8 md:gap-x-0">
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
