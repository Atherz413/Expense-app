import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { TransactionDetail } from '@/components/transactions/transaction-detail';
import { HISTORY_PATH } from '@/lib/history-path';

export const metadata: Metadata = { title: 'รายละเอียดรายการ' };

export default async function TransactionPage({ params }: PageProps<'/history/[id]'>) {
  const { id } = await params;
  return (
    <PageShell title="รายละเอียดรายการ" width="form" back={{ href: HISTORY_PATH, icon: 'back' }}>
      <TransactionDetail id={id} />
    </PageShell>
  );
}
