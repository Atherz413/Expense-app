import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { LoginForm } from '@/components/auth/login-form';
import { toReturnPath } from '@/lib/auth/next-path';

export const metadata: Metadata = { title: 'เข้าสู่ระบบ' };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next } = await searchParams;
  return (
    <AuthCard
      title="เข้าสู่ระบบ"
      alternative={{ question: 'ยังไม่มีบัญชี?', label: 'สมัครสมาชิก', href: '/register' }}
    >
      <LoginForm next={toReturnPath(next)} />
    </AuthCard>
  );
}
