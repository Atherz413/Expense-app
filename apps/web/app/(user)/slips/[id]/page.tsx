import type { Metadata } from 'next';
import { SlipDetail } from '@/components/slips/slip-detail';
import { readMonth } from '@/lib/dashboard-path';

export const metadata: Metadata = { title: 'สลิป' };

export default async function SlipPage({ params, searchParams }: PageProps<'/slips/[id]'>) {
  const { id } = await params;
  const { from, month } = await searchParams;
  return (
    <SlipDetail
      // ไปใบถัดไปแล้วต้องได้ฟอร์มใหม่ ไม่ใช่ค่าที่ค้างจากใบก่อน
      key={id}
      id={id}
      dashboardMonth={from === 'dashboard' ? readMonth(month) : undefined}
    />
  );
}
