import { standardSchemaResolver } from '@hookform/resolvers/standard-schema';
import { useRouter } from 'next/navigation';
import type { SubmitEvent } from 'react';
import { type DefaultValues, type FieldPath, type FieldValues, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { showErrorToast } from '@/components/ui/toast';
import type { AuthActionResult } from '@/lib/auth/actions';

/**
 * ฟอร์ม login และสมัคร: ตรวจด้วย schema เดียวกับ api ก่อนส่ง
 * error ของช่องไหนแสดงใต้ช่องนั้น ที่เหลือเป็น toast (spec ข้อ 11.1)
 */
export function useAuthForm<Values extends FieldValues>(
  schema: z.ZodType<Values, Values>,
  defaultValues: DefaultValues<Values>,
  submit: (values: Values) => Promise<AuthActionResult>,
) {
  const router = useRouter();
  const form = useForm<Values>({ resolver: standardSchemaResolver(schema), defaultValues });
  const { isSubmitting, isSubmitSuccessful, errors } = form.formState;

  const submitForm = form.handleSubmit(async (values) => {
    let result: AuthActionResult;
    try {
      result = await submit(values);
    } catch {
      result = { ok: false, message: 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่' };
    }
    if (result.ok) {
      router.replace(result.redirectTo);
      return;
    }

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

  return {
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => void submitForm(event),
    /** สำเร็จแล้วยังค้างสถานะนี้ไว้จนหน้าถัดไปเปิด ไม่ให้กดซ้ำ */
    isPending: isSubmitting || isSubmitSuccessful,
    fieldProps: (name: FieldPath<Values>) => ({
      ...form.register(name),
      error: errors[name]?.message as string | undefined,
    }),
  };
}
