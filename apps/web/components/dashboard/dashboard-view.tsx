'use client';

import { FabAdd } from '@/components/home/fab-add';
import { recordFromDashboardHref } from '@/lib/return-path';
import { CategoryWidget } from './category-widget';
import { MonthPicker } from './month-picker';
import { PendingReceiptsWidget } from './pending-receipts-widget';
import { RecentWidget } from './recent-widget';
import { RecurringWidget } from './recurring-widget';
import { SummaryWidget } from './summary-widget';

/** คอลัมน์ของ desktop / มือถือใช้ display: contents ให้ widget เรียงตาม order เป็น A B C D E */
const COLUMN = 'contents md:flex md:min-w-0 md:flex-1 md:flex-col md:gap-6';

/**
 * แต่ละ widget แยก component และ query ของตัวเอง พังตัวเดียวแสดงแค่ในตัวนั้น (session-guide 6.2, 6.5 #2)
 * มือถือคอลัมน์เดียว ห่าง 24 / desktop 2 คอลัมน์ต่อกันอิสระ ซ้าย A·C·D ขวา B·E ไม่มีช่องว่าง (design-system 8.3 #6)
 * ท้ายหน้าเว้น 96 px ให้รายการสุดท้ายพ้นปุ่ม ADD (design-system 4.1 #10)
 */
export function DashboardView({ month }: { month: string }) {
  return (
    <>
      <div className="flex min-w-0 flex-col gap-6 pb-24">
        <MonthPicker month={month} />
        <div className="flex min-w-0 flex-col gap-6 md:flex-row md:items-start">
          <div className={COLUMN}>
            <SummaryWidget month={month} className="order-1" />
            <RecurringWidget className="order-3" />
            <PendingReceiptsWidget month={month} className="order-4" />
          </div>
          <div className={COLUMN}>
            <CategoryWidget month={month} className="order-2" />
            <RecentWidget month={month} className="order-5" />
          </div>
        </div>
      </div>
      <FabAdd href={recordFromDashboardHref(month)} />
    </>
  );
}
