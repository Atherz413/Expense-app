import type { Metadata } from 'next';
import { PageShell } from '@/components/layout/page-shell';
import { NewRecurring } from '@/components/recurring/new-recurring';
import { RECURRING_PATH } from '@/lib/nav-items';

export const metadata: Metadata = { title: 'เพิ่มรายการประจำ' };

export default function NewRecurringPage() {
  return (
    <PageShell title="เพิ่มรายการประจำ" width="form" back={{ href: RECURRING_PATH, icon: 'close' }}>
      <NewRecurring />
    </PageShell>
  );
}
