import type { Metadata } from 'next';
import { UserList } from '@/components/admin/user-list';
import { PageShell } from '@/components/layout/page-shell';
import { ADMIN_PATH, readSearch, readUserStatus } from '@/lib/admin-path';
import { readPage } from '@/lib/history-path';

export const metadata: Metadata = { title: 'ผู้ใช้' };

export default async function AdminUsersPage({ searchParams }: PageProps<'/admin/users'>) {
  const { q, status, page } = await searchParams;
  return (
    <PageShell title="ผู้ใช้" width="list" back={{ href: ADMIN_PATH, icon: 'back' }}>
      <UserList
        filter={{ q: readSearch(q), status: readUserStatus(status), page: readPage(page) }}
      />
    </PageShell>
  );
}
