import { formatSignedMoney, type Transaction } from '@expense/shared';
import { ListRow } from '@/components/ui/list-row';
import { RowMenu } from '@/components/ui/row-menu';
import { transactionHref } from '@/lib/history-path';
import { cn } from '@/lib/utils';
import { describeTransaction } from './describe-transaction';

type TransactionRowProps = { transaction: Transaction; onEdit: () => void; onDelete: () => void };

/** design-system ข้อ 1.4, 5.3 #2: ไม่มีหมายเหตุหรือช่องทาง → ไม่แสดงส่วนนั้น */
export function TransactionRow({ transaction, onEdit, onDelete }: TransactionRowProps) {
  const { type, amount, category, note, paymentChannel } = transaction;
  const details = [note, paymentChannel?.name].filter(Boolean).join(' · ');
  return (
    <ListRow
      href={transactionHref(transaction.id)}
      menu={
        <RowMenu label={describeTransaction(transaction)} onEdit={onEdit} onDelete={onDelete} />
      }
    >
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{category.name}</span>
        {details && <span className="block truncate text-sm text-ink-secondary">{details}</span>}
      </span>
      <span
        className={cn(
          'shrink-0 font-semibold tabular-nums',
          type === 'INCOME' && 'text-success-strong',
        )}
      >
        {formatSignedMoney(type, amount)}
      </span>
    </ListRow>
  );
}
