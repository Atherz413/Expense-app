import { formatMoney, formatNetMoney, signOf, type TransactionType } from '@expense/shared';
import { cn } from '@/lib/utils';

/**
 * สีและเครื่องหมายของยอดเงิน (design-system 1.4)
 * ยอด 0 แสดง "฿0.00" ไม่มีเครื่องหมาย สีปกติ ทั้งรายรับ รายจ่าย และสุทธิ (21 Dec 2026)
 */
export function AmountText({
  type,
  amount,
  className,
}: {
  type: TransactionType;
  amount: string;
  className?: string;
}) {
  const isZero = signOf(amount) === 'zero';
  const sign = type === 'INCOME' ? '+' : '−';
  return (
    <span
      className={cn(
        'whitespace-nowrap tabular-nums',
        type === 'INCOME' && !isZero && 'text-success-strong',
        className,
      )}
    >
      {isZero ? formatMoney('0.00') : `${sign}${formatMoney(amount)}`}
    </span>
  );
}

export const IncomeText = (props: { amount: string; className?: string }) => (
  <AmountText type="INCOME" {...props} />
);

export const ExpenseText = (props: { amount: string; className?: string }) => (
  <AmountText type="EXPENSE" {...props} />
);

/** สุทธิ / คงเหลือ: บวกเขียว ติดลบแดง ศูนย์ไม่มีเครื่องหมาย */
export function NetText({ amount, className }: { amount: string; className?: string }) {
  const tone = { positive: 'text-success-strong', negative: 'text-danger-strong', zero: '' };
  return (
    <span className={cn('whitespace-nowrap tabular-nums', tone[signOf(amount)], className)}>
      {formatNetMoney(amount)}
    </span>
  );
}
