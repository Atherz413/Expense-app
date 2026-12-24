import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { SlipList } from '@/components/slips/slip-list';
import { readPage } from '@/lib/history-path';
import { HOME_PATH } from '@/lib/nav-items';

export const metadata: Metadata = { title: 'สลิป' };

export default async function SlipsPage({ searchParams }: PageProps<'/slips'>) {
  const { page } = await searchParams;
  return (
    <PageShell title="สลิป" width="list" back={{ href: HOME_PATH, icon: 'back' }}>
      <SlipList page={readPage(page)} />
    </PageShell>
  );
}
