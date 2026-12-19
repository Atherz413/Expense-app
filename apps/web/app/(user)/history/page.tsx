import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { TransactionList } from '@/components/transactions/transaction-list';
import { readPage } from '@/lib/history-path';

export const metadata: Metadata = { title: 'ประวัติรายการ' };

export default async function HistoryPage({ searchParams }: PageProps<'/history'>) {
  const { page } = await searchParams;
  return (
    <PageShell title="ประวัติรายการ" width="list" back={{ href: '/home', icon: 'back' }}>
      <TransactionList page={readPage(page)} />
    </PageShell>
  );
}
