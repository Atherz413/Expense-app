import { type Transaction } from '@expense/shared';
import { AmountText } from '@/components/history/money-text';
import { ListRow, RowText } from '@/components/ui/list-row';
import { RowMenu } from '@/components/ui/row-menu';
import { transactionHref } from '@/lib/history-path';
import { describeTransaction } from './describe-transaction';

type TransactionRowProps = {
  transaction: Transaction;
  onEdit: () => void;
  onDelete: () => void;
  variant?: 'card' | 'widget';
};

/**
 * ชื่อหมวด + "หมายเหตุ · ช่องทาง" ซ้าย / ยอด Kanit 16 + ⋯ ขวา (design-system 1.4, 8.1 #8)
 * บรรทัดรองตัดบรรทัดได้ ไม่ตัดข้อความทิ้ง (ตาม Stitch) / ไม่มีหมายเหตุหรือช่องทาง → ไม่แสดงส่วนนั้น
 */
export function TransactionRow({ transaction, onEdit, onDelete, variant }: TransactionRowProps) {
  const { type, amount, category, note, paymentChannel } = transaction;
  const detail = [note, paymentChannel?.name].filter(Boolean).join(' · ');
  return (
    <ListRow
      variant={variant}
      href={transactionHref(transaction.id)}
      menu={
        <RowMenu label={describeTransaction(transaction)} onEdit={onEdit} onDelete={onDelete} />
      }
    >
      <RowText title={category.name} detail={detail || undefined} />
      <AmountText
        type={type}
        amount={amount}
        className="shrink-0 font-heading text-title font-semibold"
      />
    </ListRow>
  );
}
