import Link from 'next/link';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { AppNameBadge } from './app-name-badge';

type AuthCardProps = {
  title: string;
  /** ลิงก์ไปอีกหน้า เช่น "ยังไม่มีบัญชี? สมัครสมาชิก" */
  alternative: { question: string; label: string; href: string };
  children: ReactNode;
};

export function AuthCard({ title, alternative, children }: AuthCardProps) {
  return (
    <>
      <AppNameBadge />
      <Card className="w-full">
        <h1 className="mb-4 font-heading text-xl font-semibold">{title}</h1>
        {children}
        <p className="mt-2 text-center text-sm">
          {alternative.question}{' '}
          <Link
            href={alternative.href}
            className="inline-flex min-h-11 items-center font-heading text-base font-semibold text-primary underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            {alternative.label}
          </Link>
        </p>
      </Card>
    </>
  );
}
