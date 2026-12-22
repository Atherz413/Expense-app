import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { EditRecurring } from '@/components/recurring/edit-recurring';
import { recurringItemHref } from '@/lib/recurring-path';

export const metadata: Metadata = { title: 'แก้ไขรายการประจำ' };

export default async function EditRecurringPage({ params }: PageProps<'/recurring/[id]/edit'>) {
  const { id } = await params;
  return (
    <PageShell
      title="แก้ไขรายการประจำ"
      width="form"
      back={{ href: recurringItemHref(id), icon: 'close' }}
    >
      <EditRecurring id={id} />
    </PageShell>
  );
}
