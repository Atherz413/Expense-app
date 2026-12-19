import { standardSchemaResolver } from '@hookform/resolvers/standard-schema';
import type { SubmitEvent } from 'react';
import { type DefaultValues, type FieldPath, type FieldValues, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { showErrorToast } from '@/components/ui/toast';
import { type SubmitFailure, UNAVAILABLE } from '@/lib/api/errors';

export type SubmitResult = { ok: true } | SubmitFailure;

type SubmitFormOptions<Values extends FieldValues> = {
  schema: z.ZodType<Values, Values>;
  defaultValues: DefaultValues<Values>;
  submit: (values: Values) => Promise<SubmitResult>;
  /** บันทึกแล้วยังอยู่หน้าเดิม ปุ่มจึงต้องกลับมากดได้ */
  staysOpen?: boolean;
};

/**
 * ฟอร์มทุกหน้า: ตรวจด้วย schema เดียวกับ api ก่อนส่ง
 * error ของช่องไหนแสดงใต้ช่องนั้น ที่เหลือเป็น toast (spec ข้อ 11.1)
 */
export function useSubmitForm<Values extends FieldValues>({
  schema,
  defaultValues,
  submit,
  staysOpen = false,
}: SubmitFormOptions<Values>) {
  const form = useForm<Values>({ resolver: standardSchemaResolver(schema), defaultValues });
  const { isSubmitting, isSubmitSuccessful, errors } = form.formState;

  const submitForm = form.handleSubmit(async (values) => {
    let result: SubmitResult;
    try {
      result = await submit(values);
    } catch {
      result = { ok: false, message: UNAVAILABLE };
    }
    if (result.ok) return;

    const fieldErrors = (result.details ?? []).filter(({ path }) => path in values);
    for (const { path, message } of fieldErrors) {
      form.setError(path as FieldPath<Values>, { message }, { shouldFocus: true });
    }
    if (fieldErrors.length === 0) {
      // ทำให้ปุ่มกลับมากดได้ เพราะยังไม่สำเร็จ
      form.setError('root', { message: result.message });
      showErrorToast(result.message);
    }
  });

  const errorOf = (name: FieldPath<Values>) => errors[name]?.message as string | undefined;

  return {
    form,
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => {
      // dialog ในฟอร์มเป็น portal แต่ React ยังส่ง submit ขึ้นไปถึงฟอร์มด้านนอก
      // ไม่หยุดไว้ การเพิ่มช่องทางจะบันทึกรายการไปด้วย
      event.stopPropagation();
      void submitForm(event);
    },
    /** สำเร็จแล้วยังค้างสถานะนี้ไว้จนหน้าถัดไปเปิดหรือ dialog ปิด ไม่ให้กดซ้ำ */
    isPending: isSubmitting || (isSubmitSuccessful && !staysOpen),
    errorOf,
    fieldProps: (name: FieldPath<Values>) => ({ ...form.register(name), error: errorOf(name) }),
  };
}
