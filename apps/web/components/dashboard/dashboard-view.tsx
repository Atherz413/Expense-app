'use client';

import { FabAdd } from '@/components/home/fab-add';
import { recordFromDashboardHref } from '@/lib/return-path';
import { CategoryWidget } from './category-widget';
import { MonthPicker } from './month-picker';
import { PendingReceiptsWidget } from './pending-receipts-widget';
import { RecentWidget } from './recent-widget';
import { RecurringWidget } from './recurring-widget';
import { SummaryWidget } from './summary-widget';

/**
 * แต่ละ widget แยก component และ query ของตัวเอง พังตัวเดียวแสดงแค่ในตัวนั้น (session-guide 6.2, 6.5 #2)
 * 🔍 รีวิว: desktop วาง 2 คอลัมน์ (design-system 4.1 #3 กำหนดแค่กว้าง ≤ 1024 px ยังไม่กำหนดคอลัมน์)
 */
export function DashboardView({ month }: { month: string }) {
  return (
    <>
      <MonthPicker month={month} />
      {/* design-system 4.1 #10: เว้นท้าย ~96 px รายการสุดท้ายไม่โดนปุ่ม ADD บัง */}
      <div className="grid items-start gap-6 pb-24 md:grid-cols-2">
        <SummaryWidget month={month} />
        <CategoryWidget month={month} />
        <RecurringWidget />
        <PendingReceiptsWidget />
        <div className="md:col-span-2">
          <RecentWidget month={month} />
        </div>
      </div>
      <FabAdd href={recordFromDashboardHref(month)} />
    </>
  );
}
