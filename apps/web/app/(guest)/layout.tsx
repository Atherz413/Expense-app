import type { ReactNode } from 'react';
import { AppToaster } from '@/components/ui/toast';

export default function GuestLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <main className="mx-auto flex min-h-dvh max-w-120 flex-col items-center justify-center gap-4 px-4 pt-[calc(env(safe-area-inset-top)+24px)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
        {children}
      </main>
      <AppToaster />
    </>
  );
}
