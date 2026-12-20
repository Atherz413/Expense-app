import type { ReactNode } from 'react';
import { AppToaster } from '@/components/ui/toast';

export default function UserLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <AppToaster belowHeader />
    </>
  );
}
