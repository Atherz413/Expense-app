import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * ไอคอนในกล่องเหนือหัวข้อ (design-system 8.1 #12 #13)
 * empty: กล่องขาว 64 เงา 3 px ไอคอน 32 / alert: กล่อง paper 48 ไม่มีเงา ไอคอน 24 สี danger
 */
export const IconBox = ({
  icon: Icon,
  tone = 'empty',
}: {
  icon: LucideIcon;
  tone?: 'empty' | 'alert';
}) => (
  <span
    aria-hidden
    className={cn(
      'flex items-center justify-center rounded-md border-2 border-ink',
      tone === 'empty' ? 'size-16 bg-card shadow-hard-sm' : 'size-12 bg-paper text-destructive',
    )}
  >
    <Icon
      className={tone === 'empty' ? 'size-8' : 'size-6'}
      strokeWidth={tone === 'empty' ? 2 : 2.5}
    />
  </span>
);
