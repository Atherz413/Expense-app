import { AppNameBadge } from '@/components/auth/app-name-badge';
import { ButtonLink } from '@/components/ui/button';

export default function LandingPage() {
  return (
    <>
      <h1>
        <AppNameBadge />
      </h1>
      <p className="mb-2 text-center text-sm text-ink-secondary">
        จดรายรับรายจ่ายเร็วบนมือถือ สแกนสลิปด้วย AI
      </p>
      <ButtonLink href="/register" className="w-full">
        สมัครสมาชิก
      </ButtonLink>
      <ButtonLink href="/login" variant="secondary" className="w-full">
        เข้าสู่ระบบ
      </ButtonLink>
    </>
  );
}
