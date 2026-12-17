import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** design-system ข้อ 5.3 #5 */
export function Card({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'rounded-md border-2 border-ink bg-card p-4 text-card-foreground shadow-hard-sm',
        className,
      )}
      {...props}
    />
  );
}
