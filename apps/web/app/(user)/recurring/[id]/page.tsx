import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { RecurringDetail } from '@/components/recurring/recurring-detail';
import { RECURRING_PATH } from '@/lib/nav-items';

export const metadata: Metadata = { title: 'รายละเอียดรายการประจำ' };

export default async function RecurringItemPage({ params }: PageProps<'/recurring/[id]'>) {
  const { id } = await params;
  return (
    <PageShell
      title="รายละเอียดรายการประจำ"
      width="form"
      back={{ href: RECURRING_PATH, icon: 'back' }}
    >
      <RecurringDetail id={id} />
    </PageShell>
  );
}
