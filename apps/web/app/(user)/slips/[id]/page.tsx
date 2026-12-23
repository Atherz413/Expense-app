import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { SlipDetail } from '@/components/slips/slip-detail';
import { SLIPS_PATH } from '@/lib/nav-items';

export const metadata: Metadata = { title: 'สลิป' };

export default async function SlipPage({ params }: PageProps<'/slips/[id]'>) {
  const { id } = await params;
  return (
    <PageShell title="สลิป" width="form" back={{ href: SLIPS_PATH, icon: 'back' }}>
      <SlipDetail id={id} />
    </PageShell>
  );
}
