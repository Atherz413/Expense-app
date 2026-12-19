import type { ReactNode } from 'react';
import { AppToaster } from '@/components/ui/toast';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <AppToaster />
    </>
  );
}
