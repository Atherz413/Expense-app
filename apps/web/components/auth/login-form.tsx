'use client';

import { loginSchema } from '@expense/shared';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { loginAction } from '@/lib/auth/actions';
import { useAuthForm } from './use-auth-form';

/** `next` = หน้าที่กลับไปหลัง login (ผ่าน toReturnPath แล้ว) */
export function LoginForm({ next = null }: { next?: string | null }) {
  const { onSubmit, isPending, fieldProps } = useAuthForm(
    loginSchema,
    { email: '', password: '' },
    loginAction,
    next,
  );
  return (
    <form method="post" noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <TextField
        label="อีเมล"
        type="email"
        autoComplete="email"
        placeholder="name@example.com"
        {...fieldProps('email')}
      />
      <TextField
        label="รหัสผ่าน"
        type="password"
        placeholder="••••••••"
        autoComplete="current-password"
        {...fieldProps('password')}
      />
      <Button
        type="submit"
        className="mt-2 w-full"
        loading={isPending}
        loadingText="กำลังเข้าสู่ระบบ..."
      >
        เข้าสู่ระบบ
      </Button>
    </form>
  );
}
