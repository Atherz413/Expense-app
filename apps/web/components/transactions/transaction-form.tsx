'use client';

import {
  todayInBangkok,
  type Transaction,
  type TransactionInput,
  transactionInputSchema,
} from '@expense/shared';
import type { ReactNode } from 'react';
import { type FieldPath, type FieldPathValue, useWatch } from 'react-hook-form';
import { type SubmitResult, useSubmitForm } from '@/components/forms/use-submit-form';
import { FormFooter } from '@/components/layout/page-shell';
import { Button } from '@/components/ui/button';
import { ToggleField } from '@/components/ui/segmented-toggle';
import { TextareaField } from '@/components/ui/textarea-field';
import { TYPE_OPTIONS } from '@/lib/labels';
import { AmountField } from './amount-field';
import { CategoryPicker } from './category-picker';
import { ChannelField } from './channel-field';
import { DateField } from './date-field';

type TransactionFormProps = {
  /** รายการที่กำลังแก้ ไม่ใส่ = บันทึกใหม่ */
  transaction?: Transaction;
  submitLabel: string;
  onSubmit: (input: TransactionInput) => Promise<SubmitResult>;
  /** ปุ่มอื่นใต้ปุ่มบันทึก */
  secondaryAction?: ReactNode;
  /** ปุ่มสลับประเภทและปุ่มหมวดเอียง −8° (Stitch หน้ารายละเอียดรายการ) */
  tilted?: boolean;
};

/** ใช้ทั้งหน้าบันทึกรายการและหน้ารายละเอียดรายการ */
export function TransactionForm({
  transaction,
  submitLabel,
  onSubmit: submit,
  secondaryAction,
  tilted = false,
}: TransactionFormProps) {
  const { form, onSubmit, isPending, errorOf, fieldProps } = useSubmitForm({
    schema: transactionInputSchema,
    defaultValues: {
      type: transaction?.type ?? 'EXPENSE',
      amount: transaction?.amount ?? '',
      date: transaction?.date ?? todayInBangkok(),
      categoryId: transaction?.category.id ?? '',
      paymentChannelId: transaction?.paymentChannel?.id ?? null,
      note: transaction?.note ?? '',
    },
    submit,
    staysOpen: Boolean(transaction),
  });
  const values = useWatch({ control: form.control }) as TransactionInput;

  function change<Name extends FieldPath<TransactionInput>>(
    name: Name,
    value: FieldPathValue<TransactionInput, Name>,
  ) {
    form.setValue(name, value);
    form.clearErrors(name);
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
      <ToggleField
        label="ประเภท"
        hideLabel
        tilted={tilted}
        options={TYPE_OPTIONS}
        value={values.type}
        // รายการประจำเป็นรายจ่ายเสมอ (spec ข้อ 10 F1)
        disabled={transaction?.source === 'RECURRING'}
        error={errorOf('type')}
        onChange={(type) => {
          change('type', type);
          change('categoryId', '');
        }}
      />
      <AmountField
        value={values.amount}
        onChange={(amount) => change('amount', amount)}
        error={errorOf('amount')}
        autoFocus={!transaction}
      />
      <CategoryPicker
        type={values.type}
        value={values.categoryId}
        onChange={(categoryId) => change('categoryId', categoryId)}
        error={errorOf('categoryId')}
        current={transaction?.category}
        tilted={tilted}
      />
      <DateField
        label="วันที่"
        value={values.date}
        onChange={(date) => change('date', date)}
        error={errorOf('date')}
      />
      <ChannelField
        value={values.paymentChannelId}
        onChange={(channelId) => change('paymentChannelId', channelId)}
        error={errorOf('paymentChannelId')}
        current={transaction?.paymentChannel ?? undefined}
      />
      <TextareaField
        // Stitch ใช้คำว่า "บันทึกช่วยจำ" ไม่มี "(ไม่บังคับ)" (ช่องค้นหาหน้าประวัติใช้คำเดียวกัน spec v2.39)
        label="บันทึกช่วยจำ"
        rows={2}
        counter={`${values.note?.length ?? 0} / 200`}
        {...fieldProps('note')}
      />
      <FormFooter>
        <Button type="submit" loading={isPending} loadingText="กำลังบันทึก...">
          {submitLabel}
        </Button>
        {secondaryAction}
      </FormFooter>
    </form>
  );
}
