'use client';

import { authUserSchema } from '@expense/shared';
import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiClient } from '@/lib/api/client';
import { LogoutButton } from './logout-button';

/** หน้าชั่วคราวของ /admin (จริงใน Phase 8) */
export function TemporaryAccountPage({ title, children }: { title: string; children?: ReactNode }) {
  const me = useQuery({
    queryKey: ['me'],
    queryFn: async () => authUserSchema.parse((await apiClient.get('/auth/me')).data),
    retry: false,
  });

  return (
    <main className="mx-auto flex min-h-dvh max-w-120 flex-col justify-center gap-4 p-4">
      <h1 className="font-heading text-headline-lg font-bold">{title}</h1>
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
      <LogoutButton />
    </main>
  );
}
