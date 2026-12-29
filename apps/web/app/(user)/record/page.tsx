import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { RecordForm } from '@/components/transactions/record-form';
import { getReturnPath } from '@/lib/return-path';

export const metadata: Metadata = { title: 'บันทึกรายการ' };

export default async function RecordPage({ searchParams }: PageProps<'/record'>) {
  const { from, month } = await searchParams;
  // ✕ กับบันทึกเสร็จกลับที่เดียวกัน: หน้าที่กดเข้ามา (session-guide ข้อ 6.4)
  const returnTo = getReturnPath(from, month);
  return (
    <PageShell title="บันทึกรายการ" width="form" back={{ href: returnTo, icon: 'close' }}>
      <RecordForm returnTo={returnTo} />
    </PageShell>
  );
}
