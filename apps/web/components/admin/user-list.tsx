'use client';

import { type AdminUser, formatDate, todayInBangkok, type UserStatus } from '@expense/shared';
import { SearchX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/common/confirm-dialog';
import { EmptyState } from '@/components/common/empty-state';
import { ErrorState } from '@/components/common/error-state';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListCard } from '@/components/ui/list-row';
import { Pagination } from '@/components/ui/pagination';
import { SearchBox } from '@/components/ui/search-box';
import { SegmentedToggle } from '@/components/ui/segmented-toggle';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/ui/status-badge';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast';
import { adminUsersHref, type UserListFilter } from '@/lib/admin-path';
import { useActivateUser, useAdminUsers, useSuspendUser } from '@/lib/api/admin';
import { toSubmitFailure } from '@/lib/api/errors';
import { cn } from '@/lib/utils';

/** spec ข้อ 10 Admin (v2.46): หยุดพิมพ์ 300 ms แล้วค้นเอง */
export const USER_SEARCH_DELAY_MS = 300;

const ALL = 'ALL';
type StatusOption = UserStatus | typeof ALL;
const STATUS_OPTIONS: readonly { value: StatusOption; label: string }[] = [
  { value: ALL, label: 'ทั้งหมด' },
  { value: 'ACTIVE', label: 'ใช้งาน' },
  { value: 'SUSPENDED', label: 'ระงับ' },
];

/** รายชื่อผู้ใช้ ค้นหา กรองสถานะ แบ่งหน้า (Stitch Admin Users) ตัวกรองอยู่ใน URL */
export function UserList({ filter }: { filter: UserListFilter }) {
  const router = useRouter();
  const go = useCallback(
    (next: UserListFilter) => router.replace(adminUsersHref(next), { scroll: false }),
    [router],
  );
  const users = useAdminUsers(filter);
  const { data: items = [], total = 0, totalPages = 0 } = users.data ?? {};
  const [suspending, setSuspending] = useState<AdminUser | null>(null);

  // เช่น เพิ่งระงับคนสุดท้ายของหน้านี้ตอนกรอง "ใช้งาน" / รอผลล่าสุดก่อน ค่าที่จำไว้อาจเก่า
  const isPastLastPage = total > 0 && items.length === 0;
  const shouldLeave = isPastLastPage && !users.isFetching;
  useEffect(() => {
    if (shouldLeave) go({ ...filter, page: totalPages });
  }, [shouldLeave, go, filter, totalPages]);

  return (
    <>
      <section aria-label="ค้นหาและกรองผู้ใช้" className="flex flex-col gap-2">
        <SearchBox
          value={filter.q ?? ''}
          onSearch={(q) => go({ ...filter, q: q || undefined, page: 1 })}
          label="ค้นหาชื่อหรืออีเมล"
          placeholder="ค้นหาชื่อหรืออีเมล..."
          delayMs={USER_SEARCH_DELAY_MS}
        />
        {/* 🔍 รีวิว: Stitch ไม่เอียง ใช้ SegmentedToggle เอียงเหมือนปุ่มสลับทุกตัวในแอป (Q7, design-system 8.8 #4) */}
        <SegmentedToggle
          label="สถานะ"
          options={STATUS_OPTIONS}
          value={filter.status ?? ALL}
          onChange={(value) =>
            go({ ...filter, status: value === ALL ? undefined : value, page: 1 })
          }
        />
      </section>

      {users.isPending || isPastLastPage ? (
        <UserListSkeleton />
      ) : !users.data ? (
        <div className="flex flex-1 flex-col justify-center py-6">
          <ErrorState
            description="ไม่สามารถดึงรายชื่อผู้ใช้ได้ กรุณาลองใหม่อีกครั้ง"
            onRetry={() => void users.refetch()}
          />
        </div>
      ) : total === 0 ? (
        // ไม่มีตัวกรองเลยว่างไม่ได้ เพราะ ADMIN เห็นตัวเองเสมอ (design-system 8.8)
        <EmptyState
          icon={SearchX}
          title="ไม่พบผู้ใช้ที่ตรงกับการค้นหา"
          description="ลองเปลี่ยนคำค้นหาหรือตัวกรองสถานะ"
          action={
            <Button variant="secondary" onClick={() => go({ page: 1 })}>
              ล้างตัวกรอง
            </Button>
          }
        />
      ) : (
        <>
          <section aria-label="รายชื่อผู้ใช้">
            <ListCard>
              {items.map((item) => (
                <UserRow key={item.id} user={item} onSuspend={() => setSuspending(item)} />
              ))}
            </ListCard>
          </section>
          <Pagination
            page={filter.page}
            totalPages={totalPages}
            hrefOf={(page) => adminUsersHref({ ...filter, page })}
          />
        </>
      )}

      {suspending && <SuspendUserDialog user={suspending} onClose={() => setSuspending(null)} />}
    </>
  );
}

const SMALL = 'text-xs font-medium';

/** Stitch: px 12 py 12 / ป้าย role ไม่เอียง (design-system 8.8 #1–#3) */
function UserRow({ user, onSuspend }: { user: AdminUser; onSuspend: () => void }) {
  const isUser = user.role === 'USER';
  return (
    <li className="flex min-w-0 flex-col gap-2 p-3">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="min-w-0 font-heading text-title font-semibold break-all">
              {user.name}
            </span>
            <RoleBadge role={user.role} />
          </div>
          <StatusBadge tone={user.status === 'ACTIVE' ? 'success' : 'danger'}>
            {user.status === 'ACTIVE' ? 'ใช้งาน' : 'ระงับ'}
          </StatusBadge>
        </div>
        <span className={cn(SMALL, 'break-all text-ink-secondary')}>{user.email}</span>
        <div className={cn(SMALL, 'flex flex-wrap gap-x-3 text-ink-secondary')}>
          {/* วันที่สมัครตามเวลาไทย */}
          <span className="tabular-nums">
            {formatDate(todayInBangkok(new Date(user.createdAt)))}
          </span>
          <span>{user.lineLinked ? '· ผูก LINE แล้ว' : '· ยังไม่ผูก LINE'}</span>
        </div>
      </div>
      {/* ระงับหรือเปิดบัญชี ADMIN ไม่ได้ จึงไม่มีปุ่ม (spec ข้อ 4) */}
      {isUser && (
        <div className="flex justify-end">
          {user.status === 'ACTIVE' ? (
            <Button variant="small" onClick={onSuspend}>
              ระงับบัญชี
            </Button>
          ) : (
            <ActivateButton user={user} />
          )}
        </div>
      )}
    </li>
  );
}

/** ไม่มี dialog เพราะไม่ใช่การลบและย้อนกลับได้ (spec ข้อ 10 Admin v2.46) */
function ActivateButton({ user }: { user: AdminUser }) {
  const activate = useActivateUser();
  async function onActivate() {
    try {
      await activate.mutateAsync(user.id);
      showSuccessToast(`เปิดบัญชี ${user.name} แล้ว`);
    } catch (error) {
      showErrorToast(toSubmitFailure(error).message);
    }
  }
  return (
    <Button
      variant="small"
      loading={activate.isPending}
      loadingText="กำลังเปิด..."
      onClick={() => void onActivate()}
    >
      เปิดบัญชี
    </Button>
  );
}

const RoleBadge = ({ role }: { role: AdminUser['role'] }) => (
  <span
    className={cn(
      'shrink-0 rounded-md px-2 py-1 font-heading text-xs font-medium',
      role === 'ADMIN' ? 'bg-ink text-paper' : 'border border-ink bg-neutral text-ink',
    )}
  >
    {role}
  </span>
);

function SuspendUserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const suspend = useSuspendUser();
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      title={`ระงับบัญชี ${user.name}?`}
      description={`${user.email} · ผู้ใช้จะ login ไม่ได้และหยุดรับแจ้งเตือน LINE`}
      confirmLabel="ระงับบัญชี"
      confirmVariant="danger"
      loadingText="กำลังระงับ..."
      evenButtons
      onConfirm={async () => {
        await suspend.mutateAsync(user.id);
        showSuccessToast(`ระงับบัญชี ${user.name} แล้ว`);
      }}
    />
  );
}

const SKELETON_NAMES = ['w-20', 'w-14', 'w-16', 'w-12'];

/** ทรงเดียวกับแถวจริง (Stitch Admin Users — Loading) */
const UserListSkeleton = () => (
  <Loading label="กำลังโหลดรายชื่อผู้ใช้">
    <Card className="divide-y divide-border p-0">
      {SKELETON_NAMES.map((name, index) => (
        <div key={index} className="flex flex-col gap-2 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Skeleton className={cn('h-5', name)} />
              <Skeleton className="h-5 w-12" />
            </div>
            <Skeleton className="h-5 w-14" />
          </div>
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-3 w-32" />
          {index > 0 && <Skeleton className="h-6 w-20 self-end" />}
        </div>
      ))}
    </Card>
  </Loading>
);
