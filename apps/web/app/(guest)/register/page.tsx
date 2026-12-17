import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { SignUpForm } from '@/components/auth/sign-up-form';

export const metadata: Metadata = { title: 'สมัครสมาชิก' };

export default function RegisterPage() {
  return (
    <AuthCard
      title="สมัครสมาชิก"
      alternative={{ question: 'มีบัญชีแล้ว?', label: 'เข้าสู่ระบบ', href: '/login' }}
    >
      <SignUpForm />
    </AuthCard>
  );
}
