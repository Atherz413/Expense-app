import { useRouter } from 'next/navigation';
import type { DefaultValues, FieldValues } from 'react-hook-form';
import type { z } from 'zod';
import { useSubmitForm } from '@/components/forms/use-submit-form';
import type { AuthActionResult } from '@/lib/auth/actions';
import { pathAfterLogin } from '@/lib/auth/route-access';

/** ฟอร์ม login และสมัคร: สำเร็จแล้วพาไปหน้าแรกของ role หรือหน้าเดิมก่อน login */
export function useAuthForm<Values extends FieldValues>(
  schema: z.ZodType<Values, Values>,
  defaultValues: DefaultValues<Values>,
  submit: (values: Values) => Promise<AuthActionResult>,
  next: string | null = null,
) {
  const router = useRouter();
  return useSubmitForm<Values>({
    schema,
    defaultValues,
    submit: async (values) => {
      const result = await submit(values);
      if (result.ok) router.replace(pathAfterLogin(result.redirectTo, next));
      return result;
    },
  });
}
