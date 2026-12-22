import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { RecordForm } from '@/components/transactions/record-form';
import { getReturnPath } from '@/lib/return-path';

export const metadata: Metadata = { title: 'บันทึกรายการ' };

export default async function RecordPage({ searchParams }: PageProps<'/record'>) {
  const { from, month } = await searchParams;
  return (
    <PageShell title="บันทึกรายการ" width="form" back={{ href: '/home', icon: 'close' }}>
      <RecordForm returnTo={getReturnPath(from, month)} />
    </PageShell>
  );
}
