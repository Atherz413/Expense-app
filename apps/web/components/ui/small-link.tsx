import Link from 'next/link';
import type { ReactNode } from 'react';

/** ลิงก์เล็กชิดขวาของหัวการ์ดหรือกล่อง Kanit 12 ขีดเส้นใต้ พื้นที่กดขยายออก 12 px (design-system 5.3 #5) */
export const SmallLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link
    href={href}
    className="relative shrink-0 font-heading text-xs font-medium text-primary underline underline-offset-2 after:absolute after:-inset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
  >
    {children}
  </Link>
);
