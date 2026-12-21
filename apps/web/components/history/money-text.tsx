import { formatNetMoney, formatSignedMoney, signOf } from '@expense/shared';
import { cn } from '@/lib/utils';

/** สีและเครื่องหมายของยอดเงิน (design-system ข้อ 1.4) */
export function IncomeText({ amount, className }: { amount: string; className?: string }) {
  return (
    <span className={cn('text-success-strong tabular-nums', className)}>
      {formatSignedMoney('INCOME', amount)}
    </span>
  );
}

export function ExpenseText({ amount, className }: { amount: string; className?: string }) {
  return (
    <span className={cn('tabular-nums', className)}>{formatSignedMoney('EXPENSE', amount)}</span>
  );
}

/** สุทธิ / คงเหลือ: บวกเขียว ติดลบแดง ศูนย์ไม่มีเครื่องหมาย */
export function NetText({ amount, className }: { amount: string; className?: string }) {
  const tone = { positive: 'text-success-strong', negative: 'text-danger-strong', zero: '' };
  return (
    <span className={cn('tabular-nums', tone[signOf(amount)], className)}>
      {formatNetMoney(amount)}
    </span>
  );
}
