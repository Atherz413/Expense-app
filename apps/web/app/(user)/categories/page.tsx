import type { Metadata } from 'next';
import { CategoryList } from '@/components/categories/category-list';
import { PageShell } from '@/components/layout/page-shell';

export const metadata: Metadata = { title: 'หมวด' };

export default function CategoriesPage() {
  return (
    <PageShell title="หมวด" width="list" back={{ href: '/home', icon: 'back' }}>
      <CategoryList />
    </PageShell>
  );
}
