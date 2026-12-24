import type { Metadata } from 'next';
import { DefaultCategoryList } from '@/components/admin/default-category-list';
import { PageShell } from '@/components/layout/page-shell';
import { ADMIN_PATH } from '@/lib/admin-path';

export const metadata: Metadata = { title: 'หมวดตั้งต้น' };

export default function AdminDefaultCategoriesPage() {
  return (
    <PageShell title="หมวดตั้งต้น" width="list" back={{ href: ADMIN_PATH, icon: 'back' }}>
      <DefaultCategoryList />
    </PageShell>
  );
}
