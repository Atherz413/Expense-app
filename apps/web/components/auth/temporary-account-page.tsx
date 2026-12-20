'use client';

import { authUserSchema } from '@expense/shared';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { showErrorToast } from '@/components/ui/toast';
import { apiClient } from '@/lib/api/client';
import { logoutAction } from '@/lib/auth/actions';
import { LOGIN_PATH } from '@/lib/auth/route-access';

/** หน้าชั่วคราวของ Home (จริงใน Phase 3) และ /admin (จริงใน Phase 8) */
export function TemporaryAccountPage({ title, children }: { title: string; children?: ReactNode }) {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const me = useQuery({
    queryKey: ['me'],
    queryFn: async () => authUserSchema.parse((await apiClient.get('/auth/me')).data),
    retry: false,
  });

  async function logout() {
    setIsLoggingOut(true);
    try {
      await logoutAction();
      // โหลดหน้าใหม่ทั้งหน้า เพื่อล้างข้อมูลของบัญชีนี้ที่ค้างในหน่วยความจำ
      window.location.assign(LOGIN_PATH);
    } catch {
      setIsLoggingOut(false);
      showErrorToast('ออกจากระบบไม่สำเร็จ กรุณาลองใหม่');
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-120 flex-col justify-center gap-4 p-4">
      <h1 className="font-heading text-2xl font-extrabold">{title}</h1>
      <Card>
        {me.isPending && <div aria-label="กำลังโหลด" className="h-12 animate-pulse bg-muted" />}
        {me.isError && (
          <div className="flex items-center justify-between gap-4">
            โหลดข้อมูลไม่สำเร็จ
            <Button variant="secondary" onClick={() => void me.refetch()}>
              ลองใหม่
            </Button>
          </div>
        )}
        {me.data && (
          <p>
            {me.data.name}
            <span className="block text-sm text-ink-secondary">{me.data.email}</span>
          </p>
        )}
      </Card>
      {children}
      <Button
        variant="secondary"
        loading={isLoggingOut}
        loadingText="กำลังออกจากระบบ..."
        onClick={() => void logout()}
      >
        ออกจากระบบ
      </Button>
    </main>
  );
}
