import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { AppToaster } from '@/components/ui/toast';
import { LoginForm } from './login-form';
import { SignUpForm } from './sign-up-form';

const { login, signUp, replace } = vi.hoisted(() => ({
  login: vi.fn(),
  signUp: vi.fn(),
  replace: vi.fn(),
}));
vi.mock('@/lib/auth/actions', () => ({ loginAction: login, signUpAction: signUp }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(cleanup);

const ITEM = '/recurring/0193d7a0-0000-7000-8000-000000000001';
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const submit = (name: string) => userEvent.click(screen.getByRole('button', { name }));

// กดส่งก่อน JavaScript โหลดเสร็จ เบราว์เซอร์จะส่งฟอร์มเอง ถ้าเป็น GET รหัสผ่านจะไปอยู่ใน URL
test.each([
  ['login', LoginForm],
  ['sign-up', SignUpForm],
])('%s never puts the password in the URL', (_name, Form) => {
  const { container } = render(<Form />);
  expect(container.querySelector('form')?.method).toBe('post');
});

describe('login', () => {
  const renderForm = () =>
    render(
      <>
        <LoginForm />
        <AppToaster />
      </>,
    );
  const fill = async () => {
    await userEvent.type(field('อีเมล'), ' Min@Mail.com ');
    await userEvent.type(field('รหัสผ่าน'), 'Secret1');
  };

  test('shows no error before the form is submitted', () => {
    renderForm();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('empty fields show an error under each field and nothing is sent', async () => {
    renderForm();
    await submit('เข้าสู่ระบบ');
    expect(field('อีเมล').getAttribute('aria-invalid')).toBe('true');
    expect(await screen.findByText('กรุณากรอกอีเมล')).toBeTruthy();
    expect(screen.getByText('กรุณากรอกรหัสผ่าน')).toBeTruthy();
    expect(login).not.toHaveBeenCalled();
  });

  test.each([
    'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
    'ล็อกชั่วคราว ลองใหม่ได้ใน 14:32 นาที',
    'บัญชีของคุณถูกระงับ กรุณาติดต่อผู้ดูแลระบบ',
  ])('shows the message of the api as a toast: %s', async (message) => {
    login.mockResolvedValue({ ok: false, message });
    renderForm();
    await fill();
    await submit('เข้าสู่ระบบ');
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(field('อีเมล').value).not.toBe('');
    expect(replace).not.toHaveBeenCalled();
  });

  test('a lost connection shows a toast and the form can be sent again', async () => {
    login.mockRejectedValue(new TypeError('Failed to fetch'));
    renderForm();
    await fill();
    await submit('เข้าสู่ระบบ');
    expect((await screen.findByRole('alert')).textContent).toContain('เชื่อมต่อไม่สำเร็จ');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'เข้าสู่ระบบ' }).disabled).toBe(
      false,
    );
  });

  test('sends a normalized email, blocks a second press and opens the next page', async () => {
    let finish: (value: unknown) => void = () => undefined;
    login.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderForm();
    await fill();
    await submit('เข้าสู่ระบบ');
    const button = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'กำลังเข้าสู่ระบบ...',
    });
    expect(button.disabled).toBe(true);
    expect(login).toHaveBeenCalledExactlyOnceWith({ email: 'min@mail.com', password: 'Secret1' });
    finish({ ok: true, redirectTo: '/home' });
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/home'));
  });

  test.each([
    ['a USER goes back to the page they came for', '/home', ITEM],
    ['an ADMIN still goes to /admin', '/admin', '/admin'],
  ])('%s', async (_name, redirectTo, expected) => {
    login.mockResolvedValue({ ok: true, redirectTo });
    render(<LoginForm next={ITEM} />);
    await fill();
    await submit('เข้าสู่ระบบ');
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith(expected));
  });
});

describe('sign-up', () => {
  const fill = async (password = 'Secret1') => {
    await userEvent.type(field('ชื่อ'), 'มิน');
    await userEvent.type(field('อีเมล'), 'min@mail.com');
    await userEvent.type(field('รหัสผ่าน'), password);
  };

  test('shows the password rule, then the exact problem', async () => {
    render(<SignUpForm />);
    expect(screen.getByText('6–72 ตัว มีตัวเลขและตัวพิมพ์ใหญ่')).toBeTruthy();
    await fill('secret1');
    await submit('สมัครสมาชิก');
    expect(await screen.findByText('รหัสผ่านต้องมีตัวพิมพ์ใหญ่ A–Z อย่างน้อย 1 ตัว')).toBeTruthy();
    expect(signUp).not.toHaveBeenCalled();
  });

  test('a used email is shown under the email field, not as a toast', async () => {
    const message = 'อีเมลนี้ถูกใช้แล้ว';
    signUp.mockResolvedValue({ ok: false, message, details: [{ path: 'email', message }] });
    render(
      <>
        <SignUpForm />
        <AppToaster />
      </>,
    );
    await fill();
    await submit('สมัครสมาชิก');
    await waitFor(() => expect(field('อีเมล').getAttribute('aria-invalid')).toBe('true'));
    expect(screen.getAllByText(message)).toHaveLength(1);
    const description = field('อีเมล').getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(description)?.textContent).toBe(message);
  });
});
