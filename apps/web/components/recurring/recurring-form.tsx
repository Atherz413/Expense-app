'use client';

import {
  type RecurringItemDetail,
  type RecurringItemInput,
  recurringItemInputSchema,
} from '@expense/shared';
import { type FieldPath, type FieldPathValue, useWatch } from 'react-hook-form';
import { type SubmitResult, useSubmitForm } from '@/components/forms/use-submit-form';
import { FormFooter } from '@/components/layout/page-shell';
import { AmountField } from '@/components/transactions/amount-field';
import { CategoryPicker } from '@/components/transactions/category-picker';
import { ChannelField } from '@/components/transactions/channel-field';
import { Button } from '@/components/ui/button';
import { ToggleField } from '@/components/ui/segmented-toggle';
import { TextField } from '@/components/ui/text-field';
import { CYCLE_OPTIONS } from '@/lib/labels';
import { DueDateFields } from './due-date-fields';
import { ModeField } from './mode-field';

type RecurringFormProps = {
  /** รายการที่กำลังแก้ ไม่ใส่ = เพิ่มใหม่ */
  item?: RecurringItemDetail;
  submitLabel: string;
  onSubmit: (input: RecurringItemInput) => Promise<SubmitResult>;
};

export function RecurringForm({ item, submitLabel, onSubmit: submit }: RecurringFormProps) {
  const { form, onSubmit, isPending, errorOf, fieldProps } = useSubmitForm({
    schema: recurringItemInputSchema,
    defaultValues: {
      name: item?.name ?? '',
      amount: item?.amount ?? '',
      categoryId: item?.category.id ?? '',
      paymentChannelId: item?.paymentChannel?.id ?? null,
      cycle: item?.cycle ?? 'MONTHLY',
      dueDay: item?.dueDay,
      dueMonth: item?.dueMonth ?? null,
      mode: item?.mode ?? 'AUTO',
    },
    submit,
  });
  // ยังไม่เลือกวันที่ dueDay เป็น undefined
  const values = useWatch({ control: form.control }) as Omit<RecurringItemInput, 'dueDay'> & {
    dueDay?: number;
  };

  function change<Name extends FieldPath<RecurringItemInput>>(
    name: Name,
    value: FieldPathValue<RecurringItemInput, Name>,
  ) {
    form.setValue(name, value);
    form.clearErrors(name);
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-1 flex-col gap-4">
      <TextField
        label="ชื่อ"
        autoComplete="off"
        autoFocus={!item}
        // design-system 8.6 #11
        className="h-12 px-4"
        {...fieldProps('name')}
      />
      <AmountField
        value={values.amount}
        onChange={(amount) => change('amount', amount)}
        error={errorOf('amount')}
      />
      <CategoryPicker
        type="EXPENSE"
        value={values.categoryId}
        onChange={(categoryId) => change('categoryId', categoryId)}
        error={errorOf('categoryId')}
        current={item?.category}
      />
      <ChannelField
        value={values.paymentChannelId}
        onChange={(channelId) => change('paymentChannelId', channelId)}
        error={errorOf('paymentChannelId')}
        current={item?.paymentChannel ?? undefined}
      />
      <div className="flex flex-col gap-2">
        <ToggleField
          label="รอบ"
          options={CYCLE_OPTIONS}
          value={values.cycle}
          onChange={(cycle) => {
            change('cycle', cycle);
            form.clearErrors('dueMonth');
          }}
          error={errorOf('cycle')}
        />
        <DueDateFields
          cycle={values.cycle}
          day={values.dueDay}
          month={values.dueMonth}
          onDayChange={(day) => change('dueDay', day)}
          onMonthChange={(month) => change('dueMonth', month)}
          dayError={errorOf('dueDay')}
          monthError={errorOf('dueMonth')}
        />
      </div>
      <ModeField
        value={values.mode}
        onChange={(mode) => change('mode', mode)}
        error={errorOf('mode')}
      />
      <FormFooter>
        <Button type="submit" loading={isPending} loadingText="กำลังบันทึก...">
          {submitLabel}
        </Button>
      </FormFooter>
    </form>
  );
}
