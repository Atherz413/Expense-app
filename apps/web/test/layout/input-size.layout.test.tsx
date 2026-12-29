import '@/app/globals.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { UserList } from '@/components/admin/user-list';
import { AuthCard } from '@/components/auth/auth-card';
import { LoginForm } from '@/components/auth/login-form';
import { SignUpForm } from '@/components/auth/sign-up-form';
import { CategoryFormDialog } from '@/components/categories/category-form-dialog';
import { DeleteCategoryDialog } from '@/components/categories/delete-category-dialog';
import { ChannelFormDialog } from '@/components/channels/channel-form-dialog';
import { DateRangeDialog } from '@/components/history/date-range-dialog';
import { HistoryFilterBar } from '@/components/history/history-filter-bar';
import { PageShell } from '@/components/layout/page-shell';
import { NewRecurring } from '@/components/recurring/new-recurring';
import { PayRoundDialog } from '@/components/recurring/pay-round-dialog';
import { TransactionForm } from '@/components/transactions/transaction-form';
import { defaultFilters } from '@/lib/history-path';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api/client', () => ({ apiClient: { get } }));
vi.mock('@/lib/auth/actions', () => ({ loginAction: vi.fn(), signUpAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

const id = (number: number) => `0193d7a0-0000-7000-8000-${String(number).padStart(12, '0')}`;
const category = (number: number, name: string, isProtected: boolean) => ({
  id: id(number),
  name,
  type: 'EXPENSE' as const,
  costType: null,
  isProtected,
});
const CATEGORIES = [category(1, 'มื้อหลัก', false), category(2, 'ไม่ระบุหมวด', true)];
const ITEM = {
  id: id(3),
  name: 'Netflix',
  amount: '9999999.99',
  cycle: 'MONTHLY' as const,
  dueDay: 15,
  dueMonth: null,
  mode: 'REMIND' as const,
  nextDueDate: '2027-01-15',
  status: 'UPCOMING' as const,
  category: { id: id(1), name: 'มื้อหลัก', isProtected: false },
  paymentChannel: null,
  openRounds: [],
  history: [],
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-21T05:00:00Z'), toFake: ['Date'] });
  get.mockImplementation((path: string) => {
    if (path.endsWith('/usage')) {
      return Promise.resolve({ data: { transactionCount: 1, recurringItemCount: 0 } });
    }
    if (path === '/admin/users') {
      return Promise.resolve({ data: { data: [], total: 0, totalPages: 0 } });
    }
    return Promise.resolve({ data: [] });
  });
});
afterEach(() => vi.useRealTimers());

const inPage = (content: ReactNode) => (
  <PageShell title="ทดสอบ" width="form" back={{ href: '/home', icon: 'back' }}>
    {content}
  </PageShell>
);
const ALTERNATIVE = { question: 'มีบัญชีแล้ว?', label: 'เข้าสู่ระบบ', href: '/login' };
const noop = () => undefined;

/** ช่องที่พิมพ์ได้ + ช่องที่หน้าตาเหมือนช่องกรอกแต่แตะแล้วเปิดรายการ */
const TYPED = 'input:not([type="radio"]):not([type="file"]), textarea';
const FIELDS = `${TYPED}, button[aria-haspopup="dialog"][aria-labelledby], [role="combobox"]`;

/** ใช้ฟอนต์สำรองของเครื่อง เพราะ next/font ไม่ทำงานนอก Next / วัดด้วยฟอนต์จริงบน build แล้วไม่มีช่องไหนโดนตัด (29 Dec 2026) */
function expectTextFits(field: HTMLElement) {
  const name = field.outerHTML.slice(0, 160);
  const style = getComputedStyle(field);
  // iOS Safari ซูมหน้าเองเมื่อแตะช่องที่ตัวอักษรเล็กกว่า 16 px
  expect(parseFloat(style.fontSize), name).toBeGreaterThanOrEqual(16);
  const innerHeight =
    field.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  expect(innerHeight, name).toBeGreaterThanOrEqual(parseFloat(style.lineHeight));
  if (field instanceof HTMLInputElement) {
    if (!field.value) field.value = field.placeholder;
    expect(field.scrollWidth, name).toBeLessThanOrEqual(field.clientWidth);
  } else if (field instanceof HTMLTextAreaElement) {
    field.value = 'ผู้ใหญ่ซื้อน้ำปั่น\nที่ปั๊มน้ำมัน';
    expect(field.scrollHeight, name).toBeLessThanOrEqual(field.clientHeight);
  } else {
    const text = field.querySelector('span')!;
    expect(text.scrollWidth, name).toBeLessThanOrEqual(text.clientWidth);
  }
}

test.each<[string, ReactNode, number[]]>([
  [
    'login',
    <AuthCard key="p" title="เข้าสู่ระบบ" alternative={ALTERNATIVE}>
      <LoginForm />
    </AuthCard>,
    [40, 40],
  ],
  [
    'sign-up',
    <AuthCard key="p" title="สมัครสมาชิก" alternative={ALTERNATIVE}>
      <SignUpForm />
    </AuthCard>,
    [40, 40, 40],
  ],
  // จำนวนเงิน วันที่ ช่องทาง บันทึกช่วยจำ
  [
    'transaction form',
    inPage(<TransactionForm submitLabel="บันทึกรายการ" onSubmit={vi.fn()} />),
    [62, 48, 48, 68],
  ],
  ['new recurring', inPage(<NewRecurring />), [48, 62, 48, 48]],
  [
    'pay round',
    <PayRoundDialog
      key="p"
      item={ITEM}
      round={{ id: id(4), dueDate: '2026-12-15' }}
      onClose={noop}
    />,
    [54, 44, 44],
  ],
  ['category dialog', <CategoryFormDialog key="p" initialType="EXPENSE" onClose={noop} />, [40]],
  ['channel dialog', <ChannelFormDialog key="p" onClose={noop} />, [40]],
  [
    'delete category',
    <DeleteCategoryDialog
      key="p"
      category={CATEGORIES[0]!}
      categories={CATEGORIES}
      onClose={noop}
    />,
    [40],
  ],
  [
    'date range',
    <DateRangeDialog key="p" {...defaultFilters()} onClose={noop} onApply={noop} />,
    [48, 48],
  ],
])('%s: text is at least 16 px and is not cut at 360 px', async (_, content, heights) => {
  render(<QueryClientProvider client={new QueryClient()}>{content}</QueryClientProvider>);
  await vi.waitFor(() => expect(document.querySelectorAll(FIELDS)).toHaveLength(heights.length));
  await document.fonts.ready;
  expect(window.innerWidth).toBe(360);
  const fields = [...document.querySelectorAll<HTMLElement>(FIELDS)];
  expect(fields.map((field) => field.getBoundingClientRect().height)).toEqual(heights);
  fields.forEach(expectTextFits);
});

test('yearly due date: both fields in one row are at least 16 px and not cut', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      {inPage(<NewRecurring />)}
    </QueryClientProvider>,
  );
  await userEvent.click(page.getByText('ทุกปี'));
  await expect.element(page.getByText('เลือกเดือน')).toBeVisible();
  document.querySelectorAll<HTMLElement>(FIELDS).forEach(expectTextFits);
});

test.each<[string, ReactNode]>([
  ['history search', <HistoryFilterBar key="p" filters={defaultFilters()} onChange={noop} />],
  ['admin user search', <UserList key="p" filter={{ page: 1 }} />],
])('%s: text is at least 16 px and the box stays 40 px high', async (_, content) => {
  render(<QueryClientProvider client={new QueryClient()}>{inPage(content)}</QueryClientProvider>);
  await vi.waitFor(() => expect(document.querySelector('input[type="search"]')).not.toBeNull());
  await document.fonts.ready;
  const search = document.querySelector<HTMLElement>('input[type="search"]')!;
  expectTextFits(search);
  expect(search.parentElement!.getBoundingClientRect().height).toBe(40);
});
