'use client';

import {
  formatDate,
  payOccurrenceInputSchema,
  type RecurringItemDetail,
  todayInBangkok,
} from '@expense/shared';
import { useWatch } from 'react-hook-form';
import { useSubmitForm } from '@/components/forms/use-submit-form';
import { AmountField } from '@/components/transactions/amount-field';
import { ChannelField } from '@/components/transactions/channel-field';
import { DateField } from '@/components/transactions/date-field';
import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { showSuccessToast } from '@/components/ui/toast';
import { toSubmitFailure } from '@/lib/api/errors';
import { usePayRound } from '@/lib/api/recurring';

type PayRoundDialogProps = {
  item: RecurringItemDetail;
  round: { id: string; dueDate: string };
  onClose: () => void;
};

/** หมวดใช้ของรายการประจำ แก้ที่นี่ได้แค่ยอด วันที่ และช่องทาง (spec ข้อ 10 F2) */
export function PayRoundDialog({ item, round, onClose }: PayRoundDialogProps) {
  const pay = usePayRound();
  const { form, onSubmit, isPending, errorOf } = useSubmitForm({
    schema: payOccurrenceInputSchema,
    defaultValues: {
      amount: item.amount,
      date: todayInBangkok(),
      paymentChannelId: item.paymentChannel?.id ?? null,
    },
    submit: async (input) => {
      try {
        await pay.mutateAsync({ id: round.id, ...input });
      } catch (error) {
        return toSubmitFailure(error);
      }
      showSuccessToast('บันทึกการจ่ายแล้ว');
      onClose();
      return { ok: true };
    },
  });
  const [amount, date, paymentChannelId] = useWatch({
    control: form.control,
    name: ['amount', 'date', 'paymentChannelId'],
  });

  return (
    <Dialog open onClose={onClose} title="บันทึกการจ่าย" locked={isPending}>
      <p className="mt-1 text-sm break-words text-ink-secondary">
        {item.name} · รอบ {formatDate(round.dueDate)}
      </p>
      <form noValidate onSubmit={onSubmit} className="mt-4 flex flex-col gap-3">
        <AmountField
          compact
          value={amount}
          onChange={(value) => {
            form.setValue('amount', value);
            form.clearErrors('amount');
          }}
          error={errorOf('amount')}
        />
        <DateField
          compact
          label="วันที่"
          value={date}
          onChange={(value) => {
            form.setValue('date', value);
            form.clearErrors('date');
          }}
          error={errorOf('date')}
        />
        <ChannelField
          compact
          value={paymentChannelId}
          onChange={(value) => {
            form.setValue('paymentChannelId', value);
            form.clearErrors('paymentChannelId');
          }}
          error={errorOf('paymentChannelId')}
          current={item.paymentChannel ?? undefined}
        />
        <DialogActions even className="mt-2">
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            ยกเลิก
          </Button>
          <Button type="submit" loading={isPending} loadingText="กำลังบันทึก...">
            บันทึกการจ่าย
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
