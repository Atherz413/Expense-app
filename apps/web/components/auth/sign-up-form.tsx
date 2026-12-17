'use client';

import { signUpSchema } from '@expense/shared';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { signUpAction } from '@/lib/auth/actions';
import { useAuthForm } from './use-auth-form';

export function SignUpForm() {
  const { onSubmit, isPending, fieldProps } = useAuthForm(
    signUpSchema,
    { name: '', email: '', password: '' },
    signUpAction,
  );
  return (
    <form method="post" noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <TextField label="ชื่อ" autoComplete="name" placeholder="เช่น มิน" {...fieldProps('name')} />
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
        autoComplete="new-password"
        hint="6–72 ตัว มีตัวเลขและตัวพิมพ์ใหญ่"
        {...fieldProps('password')}
      />
      <Button
        type="submit"
        className="mt-2 w-full"
        loading={isPending}
        loadingText="กำลังสมัครสมาชิก..."
      >
        สมัครสมาชิก
      </Button>
    </form>
  );
}
