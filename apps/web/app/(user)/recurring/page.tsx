import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { RecurringList } from '@/components/recurring/recurring-list';
import { readPage } from '@/lib/history-path';
import { HOME_PATH } from '@/lib/nav-items';

export const metadata: Metadata = { title: 'รายการประจำ' };

export default async function RecurringPage({ searchParams }: PageProps<'/recurring'>) {
  const { page } = await searchParams;
  return (
    <PageShell title="รายการประจำ" width="list" back={{ href: HOME_PATH, icon: 'back' }}>
      <RecurringList page={readPage(page)} />
    </PageShell>
  );
}
