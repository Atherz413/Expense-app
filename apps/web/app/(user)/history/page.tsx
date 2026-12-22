import type { Metadata } from 'next';
import { HistoryView } from '@/components/history/history-view';
import { PageShell } from '@/components/layout/page-shell';
import { readFilters, readPage } from '@/lib/history-path';

export const metadata: Metadata = { title: 'ประวัติรายการ' };

export default async function HistoryPage({ searchParams }: PageProps<'/history'>) {
  const params = await searchParams;
  return (
    <PageShell title="ประวัติรายการ" width="list" back={{ href: '/home', icon: 'back' }}>
      <HistoryView filters={readFilters(params)} page={readPage(params.page)} />
    </PageShell>
  );
}
