'use client';

import type { AdminStats } from '@expense/shared';
import { ChevronRight, type LucideIcon, Receipt, Tags, Users } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { LogoutButton } from '@/components/auth/logout-button';
import { ErrorState } from '@/components/common/error-state';
import { SlipBadge } from '@/components/slips/slip-badge';
import { Card } from '@/components/ui/card';
import { Loading, Skeleton } from '@/components/ui/skeleton';
import { ADMIN_DEFAULT_CATEGORIES_PATH, ADMIN_USERS_PATH } from '@/lib/admin-path';
import { useAdminStats } from '@/lib/api/admin';
import { cn } from '@/lib/utils';
import { formatCount } from './format-count';

/**
 * หน้าแรกของ ADMIN (Stitch Admin Overview) ตัวเลขรวมเท่านั้น ไม่มียอดเงิน (spec ข้อ 10 Admin)
 * ลิงก์และปุ่มออกจากระบบแสดงตลอด ไม่รอสถิติ (design-system 8.8 #5 #6)
 */
export function AdminOverview() {
  const stats = useAdminStats();
  return (
    <>
      {stats.data ? (
        <StatCards stats={stats.data} />
      ) : stats.isError ? (
        <ErrorState
          description="ไม่สามารถดึงสถิติได้ กรุณาลองใหม่อีกครั้ง"
          onRetry={() => void stats.refetch()}
        />
      ) : (
        <StatSkeleton />
      )}
      <nav aria-label="เมนูผู้ดูแลระบบ" className="flex flex-col gap-3 pt-1">
        <MenuLink href={ADMIN_USERS_PATH} icon={Users} label="ผู้ใช้" />
        <MenuLink href={ADMIN_DEFAULT_CATEGORIES_PATH} icon={Tags} label="หมวดตั้งต้น" />
      </nav>
      <LogoutButton />
    </>
  );
}

const TITLE = 'font-heading text-title font-semibold';
const NUMBER = 'font-heading text-display font-bold tabular-nums';
const CAPTION = 'text-xs font-medium';

function StatCard({
  title,
  icon: Icon,
  className,
  children,
}: {
  title: string;
  icon?: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card role="region" aria-label={title} className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className={TITLE}>{title}</span>
        {Icon && <Icon aria-hidden className="size-4 shrink-0" strokeWidth={2} />}
      </div>
      {children}
    </Card>
  );
}

function StatCards({ stats }: { stats: AdminStats }) {
  const { users, receipts } = stats;
  return (
    <>
      <StatCard title="ผู้ใช้ทั้งหมด" icon={Users}>
        <span className={NUMBER}>{formatCount(users.total)}</span>
        <div className="flex items-center gap-3 border-t border-border pt-1 tabular-nums">
          <span className={cn(CAPTION, 'text-success-strong')}>
            ใช้งาน {formatCount(users.active)}
          </span>
          <span aria-hidden className={cn(CAPTION, 'text-ink-muted')}>
            /
          </span>
          <span className={cn(CAPTION, 'text-danger-strong')}>
            ระงับ {formatCount(users.suspended)}
          </span>
        </div>
      </StatCard>
      <div className="grid grid-cols-2 items-stretch gap-3">
        <StatCard title="ผู้ใช้ใหม่เดือนนี้" className="justify-between p-3">
          <span className={NUMBER}>{formatCount(stats.newUsersThisMonth)}</span>
        </StatCard>
        <StatCard title="รายการเดือนนี้" className="justify-between p-3">
          <span className={NUMBER}>{formatCount(stats.transactionsThisMonth)}</span>
        </StatCard>
      </div>
      <StatCard title="สลิปตามสถานะ" icon={Receipt} className="gap-3">
        <div className="flex flex-col gap-1">
          <span className={cn(CAPTION, 'text-ink-secondary')}>AI อ่านสำเร็จ (เดือนนี้)</span>
          {/* ยังไม่มีสลิปที่อ่านจบเดือนนี้ (spec ข้อ 10 Admin) */}
          <span className={NUMBER}>
            {stats.aiSuccessPercent === null ? '—' : `${stats.aiSuccessPercent}%`}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
          {/* UPLOADED นับรวมใน "กำลังอ่าน..." (spec ข้อ 10 Admin v2.46) */}
          <SlipCount status="PROCESSING" count={receipts.reading} />
          <SlipCount status="EXTRACTED" count={receipts.extracted} />
          <SlipCount status="FAILED" count={receipts.failed} />
          <SlipCount status="CONFIRMED" count={receipts.confirmed} />
        </div>
      </StatCard>
      <Card
        role="region"
        aria-label="ผูก LINE แล้ว"
        className="flex items-center justify-between gap-3"
      >
        <div className="flex flex-col gap-1">
          <span className={TITLE}>ผูก LINE แล้ว</span>
          <span className={cn(CAPTION, 'text-ink-secondary')}>บัญชีที่เปิดแจ้งเตือนทาง LINE</span>
        </div>
        <span className={cn(NUMBER, 'shrink-0')}>{formatCount(stats.lineLinked)}</span>
      </Card>
    </>
  );
}

const SlipCount = ({
  status,
  count,
}: {
  status: 'PROCESSING' | 'EXTRACTED' | 'FAILED' | 'CONFIRMED';
  count: number;
}) => (
  <div className="flex min-w-0 items-center justify-between gap-2">
    <SlipBadge status={status} />
    <span className="font-heading text-headline font-semibold tabular-nums">
      {formatCount(count)}
    </span>
  </div>
);

/** Stitch: การ์ดลิงก์ p 16 ไอคอน 16 เส้น 2.2 / ลูกศร เส้น 2.5 */
const MenuLink = ({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
}) => (
  <Link
    href={href}
    className={cn(
      'flex min-h-11 items-center justify-between gap-3 rounded-md border-2 border-ink bg-card p-4 shadow-hard-sm',
      'active:translate-[3px] active:shadow-none',
      'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink',
    )}
  >
    <span className="flex items-center gap-3">
      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={2.2} />
      <span className={TITLE}>{label}</span>
    </span>
    <ChevronRight aria-hidden className="size-4 shrink-0" strokeWidth={2.5} />
  </Link>
);

/** ทรงเดียวกับการ์ดจริง หน้าไม่กระโดดตอนข้อมูลมา (design-system 8.8 #5) */
function StatSkeleton() {
  return (
    <Loading className="flex flex-col gap-4" label="กำลังโหลดสถิติ">
      <Card className="flex flex-col gap-2">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-8 w-16" />
        <Skeleton className="h-3 w-32" />
      </Card>
      <div className="grid grid-cols-2 gap-3">
        {[0, 1].map((index) => (
          <Card key={index} className="flex flex-col gap-2 p-3">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-8 w-14" />
          </Card>
        ))}
      </div>
      <Card className="flex flex-col gap-3">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-8 w-16" />
        <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
          {[0, 1, 2, 3].map((index) => (
            <Skeleton key={index} className="h-6" />
          ))}
        </div>
      </Card>
      <Card className="flex items-center justify-between">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-8 w-12" />
      </Card>
    </Loading>
  );
}
