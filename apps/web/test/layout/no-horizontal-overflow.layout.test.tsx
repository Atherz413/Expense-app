import '@/app/globals.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import NotFound from '@/app/not-found';
import { AdminOverview } from '@/components/admin/admin-overview';
import { DefaultCategoryList } from '@/components/admin/default-category-list';
import { UserList } from '@/components/admin/user-list';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import { HistoryView } from '@/components/history/history-view';
import { HomeScreen } from '@/components/home/home-screen';
import { PageShell } from '@/components/layout/page-shell';
import { NewRecurring } from '@/components/recurring/new-recurring';
import { RecurringDetail } from '@/components/recurring/recurring-detail';
import { RecurringList } from '@/components/recurring/recurring-list';
import { SlipDetail } from '@/components/slips/slip-detail';
import { SlipList } from '@/components/slips/slip-list';
import { defaultFilters } from '@/lib/history-path';

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api/client', () => ({ apiClient: { get, post } }));
vi.mock('@/lib/auth/actions', () => ({ logoutAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

const id = (number: number) => `0193d7a0-0000-7000-8000-${String(number).padStart(12, '0')}`;
const LONG = 'ค่าอาหารเย็นกับเพื่อนร่วมงานที่ร้านอาหารญี่ปุ่นย่านสุขุมวิทหลังเลิกงานวันศุกร์';
const transaction = (number: number) => ({
  id: id(number),
  type: number % 2 ? 'EXPENSE' : 'INCOME',
  amount: '9999999.99',
  date: '2026-12-11',
  note: LONG,
  source: 'MANUAL',
  recurringItemId: null,
  receiptId: null,
  category: { id: id(100), name: 'ของขวัญ & ทำบุญ', isProtected: false },
  paymentChannel: { id: id(50), name: 'บัตรเครดิตกรุงไทยสะสมแต้ม' },
});
const occurrence = (number: number, status: string) => ({
  id: id(number),
  recurringItemId: id(90),
  name: 'ค่าอินเทอร์เน็ตบ้านคอนโดใหม่รายเดือน',
  amount: '9999999.99',
  dueDate: '2026-12-18',
  mode: status === 'PAID' ? 'AUTO' : 'REMIND',
  status,
});

/** ยาวสุดที่ตั้งได้ (50 ตัวอักษร) แบบไม่มีช่องให้ตัดบรรทัด */
const LONGEST_NAME = 'W'.repeat(50);
const recurringItem = (number: number, status: string) => ({
  id: id(number),
  name: number % 2 ? LONGEST_NAME : 'ค่าส่วนกลางคอนโดและค่าที่จอดรถเพิ่มเติมรายปีของบ้าน',
  amount: '9999999.99',
  cycle: 'YEARLY',
  dueDay: 31,
  dueMonth: 12,
  mode: 'AUTO',
  nextDueDate: '2027-12-31',
  status,
});
const recurringDetail = {
  ...recurringItem(1, 'OVERDUE'),
  category: { id: id(100), name: 'ของขวัญ & ทำบุญ', isProtected: false },
  paymentChannel: null,
  openRounds: [
    { id: id(11), dueDate: '2025-12-31', status: 'OVERDUE' },
    { id: id(12), dueDate: '2026-12-31', status: 'UPCOMING' },
  ],
  history: [
    {
      id: id(13),
      dueDate: '2024-12-31',
      status: 'PAID',
      amount: '9999999.99',
      transactionId: id(1),
    },
    { id: id(14), dueDate: '2023-12-31', status: 'SKIPPED', amount: null, transactionId: null },
  ],
};

/** อีเมลยาวสุดที่ระบบรับ (254 ตัว) ไม่มีช่องให้ตัดบรรทัด */
const LONGEST_EMAIL = `${'a'.repeat(64)}@${'b'.repeat(185)}.com`;
const adminUser = (number: number, role: 'USER' | 'ADMIN', status: 'ACTIVE' | 'SUSPENDED') => ({
  id: id(number),
  name: LONGEST_NAME,
  email: LONGEST_EMAIL,
  role,
  status,
  createdAt: '2026-12-02T17:30:00.000Z',
  lineLinked: number % 2 === 0,
});

/** ข้อมูลที่ยาวและยอดใหญ่สุดที่เป็นไปได้ เพื่อหาจุดที่ดันหน้าให้กว้างเกินจอ */
/** ชื่อร้านยาวสุดที่ไม่มีช่องให้ตัดบรรทัด */
const RECEIPT = {
  id: id(1),
  status: 'CONFIRMED',
  amount: '9999999.99',
  createdAt: '2026-12-21T05:00:00.000Z',
  transactionId: id(2),
  aiDate: '2026-12-11',
  aiMerchant: 'W'.repeat(200),
  aiCategoryId: null,
  retriesLeft: 3,
};
const REPLIES: Record<string, unknown> = {
  '/dashboard/summary': {
    income: '9999999.99',
    expense: '9999999.99',
    balance: '-9999999.99',
    fixedExpense: '9999999.99',
    flexibleExpense: '9999999.99',
  },
  '/dashboard/categories': {
    top: [1, 2, 3, 4, 5].map((n) => ({
      category: { id: id(n), name: 'อินเทอร์เน็ต & โทรศัพท์มือถือ', isProtected: false },
      amount: '9999999.99',
    })),
    others: { amount: '9999999.99', categoryIds: [id(6), id(7)] },
  },
  '/dashboard/recurring': {
    overdue: { items: [occurrence(1, 'OVERDUE')], total: 9 },
    dueSoon: { items: [occurrence(2, 'UPCOMING')], total: 1 },
    recentAuto: { items: [occurrence(3, 'PAID')], total: 1 },
  },
  '/dashboard/pending-receipts': {
    items: [
      {
        id: id(1),
        status: 'FAILED',
        aiAmount: '9999999.99',
        aiMerchant: 'ธนาคารกสิกรไทย สาขาเซ็นทรัลเวิลด์',
        createdAt: '2026-12-11T05:00:00.000Z',
      },
    ],
    total: 7,
  },
  '/dashboard/badges': { overdueRecurring: 120, pendingReceipts: 120 },
  '/transactions': { data: [1, 2, 3, 4, 5].map(transaction), total: 100, totalPages: 5 },
  '/transactions/summary': { income: '9999999.99', expense: '9999999.99', net: '-9999999.99' },
  '/recurring-items': {
    data: ['UPCOMING', 'PAID', 'OVERDUE', 'SKIPPED'].map((status, index) =>
      recurringItem(index + 1, status),
    ),
    total: 100,
    totalPages: 5,
  },
  [`/recurring-items/${id(1)}`]: recurringDetail,
  '/receipts': {
    data: (['UPLOADED', 'EXTRACTED', 'FAILED', 'CONFIRMED'] as const).map((status, index) => ({
      id: id(index + 1),
      status,
      amount: '9999999.99',
      createdAt: '2026-12-11T05:00:00.000Z',
      transactionId: status === 'CONFIRMED' ? id(9) : null,
    })),
    total: 100,
    totalPages: 5,
  },
  [`/receipts/${id(1)}`]: RECEIPT,
  '/admin/stats': {
    users: { total: 9999999, active: 9999999, suspended: 9999999 },
    newUsersThisMonth: 9999999,
    transactionsThisMonth: 9999999,
    receipts: { reading: 9999999, extracted: 9999999, failed: 9999999, confirmed: 9999999 },
    aiSuccessPercent: 100,
    lineLinked: 9999999,
  },
  '/admin/users': {
    data: [
      adminUser(1, 'ADMIN', 'ACTIVE'),
      adminUser(2, 'USER', 'ACTIVE'),
      adminUser(3, 'USER', 'SUSPENDED'),
    ],
    total: 100,
    totalPages: 34,
  },
  '/admin/default-categories': [
    { id: id(1), name: 'W'.repeat(30), type: 'EXPENSE', costType: 'FIXED' },
    { id: id(2), name: 'ค่าส่วนกลางคอนโดและที่จอดรถเพิ่ม', type: 'EXPENSE', costType: 'FLEXIBLE' },
  ],
  '/categories/frequent': [],
  '/categories': [],
  '/payment-channels': [],
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-21T05:00:00Z'), toFake: ['Date'] });
  get.mockImplementation((path: string) => Promise.resolve({ data: REPLIES[path] }));
});
afterEach(() => vi.useRealTimers());

function show(page: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
}

/** กว้างไม่เกินจอ 360 px และไม่มีส่วนไหนยื่นเกินขอบขวา */
async function expectNoOverflow(waitForText: string) {
  await waitFor(() => expect(document.body.textContent).toContain(waitForText));
  expect(window.innerWidth).toBe(360);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  const wide = [...document.body.querySelectorAll<HTMLElement>('main *')].filter(
    (element) => element.getBoundingClientRect().right > 360.5,
  );
  expect(wide.map((element) => element.outerHTML.slice(0, 120))).toEqual([]);
}

test('the not-found page fits 360 px', async () => {
  show(<NotFound />);
  await expectNoOverflow('ไม่พบหน้านี้');
});

test('Dashboard fits 360 px with the longest names and biggest amounts', async () => {
  show(
    <PageShell title="สรุปภาพรวม" width="wide" back={{ href: '/home', icon: 'back' }}>
      <DashboardView month="2026-12" />
    </PageShell>,
  );
  await expectNoOverflow('ธนาคารกสิกรไทย');
});

test('History fits 360 px with long notes and biggest totals', async () => {
  show(
    <PageShell title="ประวัติรายการ" width="list" back={{ href: '/home', icon: 'back' }}>
      <HistoryView filters={defaultFilters()} page={1} />
    </PageShell>,
  );
  await expectNoOverflow('หน้า 1 จาก 5');
});

test('Recurring list fits 360 px with the longest names', async () => {
  show(
    <PageShell title="รายการประจำ" width="list" back={{ href: '/home', icon: 'back' }}>
      <RecurringList page={1} />
    </PageShell>,
  );
  await expectNoOverflow('หน้า 1 จาก 5');
});

test('Recurring detail and its dialogs fit 360 px with the longest name', async () => {
  show(
    <PageShell
      title="รายละเอียดรายการประจำ"
      width="form"
      back={{ href: '/recurring', icon: 'back' }}
    >
      <RecurringDetail id={id(1)} />
    </PageShell>,
  );
  await expectNoOverflow('ประวัติรอบที่ผ่านมา');
  // ปุ่มเล็กเห็นสูง 28 แต่กดได้ 44 (design-system 8.6 #6)
  const small = [...document.querySelectorAll('button')].find((b) => b.textContent === 'ไม่ได้ตัด');
  if (!small) throw new Error('ต้องมีปุ่มไม่ได้ตัด');
  expect(small.getBoundingClientRect().height).toBe(28);
  expect(parseFloat(getComputedStyle(small, '::after').height)).toBeGreaterThanOrEqual(44);
  for (const name of ['จ่ายแล้ว', 'ข้ามรอบนี้', 'ไม่ได้ตัด', 'ลบรายการประจำ']) {
    await userEvent.click(page.getByRole('button', { name }).first());
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.scrollWidth).toBeLessThanOrEqual(dialog?.clientWidth ?? 0);
    expect(dialog?.getBoundingClientRect().right).toBeLessThanOrEqual(344.5);
    await userEvent.click(page.getByRole('button', { name: 'ยกเลิก' }));
  }
});

// design-system 8.6 #8: ช่องวันที่กดได้อย่างน้อย 44 × 44 ที่จอ 360
test('Recurring form fits 360 px and every day cell is at least 44 px', async () => {
  show(
    <PageShell title="เพิ่มรายการประจำ" width="form" back={{ href: '/recurring', icon: 'close' }}>
      <NewRecurring />
    </PageShell>,
  );
  await userEvent.click(page.getByText('ทุกปี'));
  await expectNoOverflow('เลือกเดือน');
  for (const text of ['เลือกเดือน', 'เลือกวันที่']) {
    const value = page.getByText(text).element();
    expect(value.scrollWidth, text).toBeLessThanOrEqual(value.clientWidth);
  }
  await userEvent.click(page.getByText('เลือกวันที่'));
  const cells = [...document.querySelectorAll('[role="dialog"] button[aria-pressed]')];
  expect(cells).toHaveLength(31);
  for (const cell of cells) {
    const box = cell.getBoundingClientRect();
    expect(box.width).toBeGreaterThanOrEqual(43.99);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.right).toBeLessThanOrEqual(344);
  }
});

test('Slips and its retry dialog fit 360 px', async () => {
  show(
    <PageShell title="สลิป" width="list" back={{ href: '/home', icon: 'back' }}>
      <SlipList page={1} />
    </PageShell>,
  );
  await expectNoOverflow('หน้า 1 จาก 5');
  post.mockRejectedValue(new Error('network'));
  await userEvent.upload(page.getByLabelText('เลือกรูปสลิป'), new File(['x'], 'slip.jpg'));
  await expect.element(page.getByRole('dialog')).toBeVisible();
  const dialog = document.querySelector('[role="dialog"]');
  expect(dialog?.scrollWidth).toBeLessThanOrEqual(dialog?.clientWidth ?? 0);
  expect(dialog?.getBoundingClientRect().right).toBeLessThanOrEqual(344.5);
});

test('A slip much wider than the screen is scaled to fit 360 px', async () => {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [3000, 6000];
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
  if (!blob) throw new Error('ต้องสร้างรูปได้');
  const imageUrl = { url: URL.createObjectURL(blob), expiresAt: '2026-12-21T05:10:00.000Z' };
  get.mockImplementation((path: string) =>
    Promise.resolve({ data: path.endsWith('/image-url') ? imageUrl : REPLIES[path] }),
  );
  show(<SlipDetail id={id(1)} />);
  await waitFor(() => expect(document.querySelector('img')?.naturalWidth).toBe(3000));
  await expectNoOverflow('ยืนยันแล้ว');
  const { width, height } = document.querySelector('img')!.getBoundingClientRect();
  expect(height / width).toBeCloseTo(2, 1);
});

test.each([
  ['PROCESSING', 'กำลังอ่านสลิป...'],
  ['EXTRACTED', 'AI กรอกให้แล้ว ตรวจก่อนบันทึก'],
  ['FAILED', 'AI อ่านสลิปนี้ไม่ได้'],
])('confirming a %s slip fits 360 px', async (status, text) => {
  get.mockImplementation((path: string) =>
    path.endsWith('/image-url')
      ? new Promise(() => undefined)
      : Promise.resolve({
          data:
            path === `/receipts/${id(1)}`
              ? { ...RECEIPT, status, transactionId: null }
              : REPLIES[path],
        }),
  );
  show(<SlipDetail id={id(1)} />);
  await expectNoOverflow(text);
});

test('Home fits 360 px', async () => {
  show(<HomeScreen />);
  await expectNoOverflow('10,000,000 / 10,000,000');
});

// Stitch: ไอคอนสีเข้มอยู่บน เงา teal อยู่หลัง — ไอคอนเงามี transform จึงเคยถูกวาดทับไอคอนหลัก
test('Home tile icons draw navy on top of the teal shadow', async () => {
  show(<HomeScreen />);
  await expectNoOverflow('10,000,000 / 10,000,000');
  const tiles = [...document.querySelectorAll<HTMLAnchorElement>('main a')].filter((link) =>
    link.querySelector('svg.lucide'),
  );
  expect(tiles).toHaveLength(8);
  for (const tile of tiles) {
    const [shadow, icon] = [...tile.querySelectorAll<SVGElement>('svg.lucide')];
    if (!shadow || !icon) throw new Error('tile ต้องมีไอคอน 2 ชั้น');
    expect(shadow.classList.contains('text-teal')).toBe(true);
    const box = icon.getBoundingClientRect();
    const top = document
      .elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2)
      .find((element) => element.closest('svg.lucide'))
      ?.closest('svg.lucide');
    expect(top, tile.getAttribute('aria-label') ?? '').toBe(icon);
  }
});

test('Admin overview fits 360 px with the biggest numbers', async () => {
  show(
    <PageShell title="ภาพรวมระบบ" width="list">
      <AdminOverview />
    </PageShell>,
  );
  await expectNoOverflow('9,999,999');
});

test('Admin users and the suspend dialog fit 360 px with the longest name and email', async () => {
  show(
    <PageShell title="ผู้ใช้" width="list" back={{ href: '/admin', icon: 'back' }}>
      <UserList filter={{ page: 1 }} />
    </PageShell>,
  );
  await expectNoOverflow('หน้า 1 จาก 34');
  await userEvent.click(page.getByRole('button', { name: 'ระงับบัญชี' }));
  await expect.element(page.getByRole('dialog')).toBeVisible();
  const dialog = document.querySelector('[role="dialog"]');
  expect(dialog?.textContent).toContain(LONGEST_EMAIL);
  expect(dialog?.scrollWidth).toBeLessThanOrEqual(dialog?.clientWidth ?? 0);
  expect(dialog?.getBoundingClientRect().right).toBeLessThanOrEqual(344.5);
  const wide = [...(dialog?.querySelectorAll<HTMLElement>('*') ?? [])].filter(
    (element) => element.getBoundingClientRect().right > 344.5,
  );
  expect(wide.map((element) => element.outerHTML.slice(0, 120))).toEqual([]);
});

test('Admin default categories fit 360 px with the longest name', async () => {
  show(
    <PageShell title="หมวดตั้งต้น" width="list" back={{ href: '/admin', icon: 'back' }}>
      <DefaultCategoryList />
    </PageShell>,
  );
  await expectNoOverflow('W'.repeat(30));
});

test('A small button keeps its height and one line while loading', async () => {
  post.mockImplementation(() => new Promise(() => {}));
  show(<UserList filter={{ page: 1 }} />);
  const button = page.getByRole('button', { name: 'เปิดบัญชี' });
  await expect.element(button).toBeVisible();
  const element = button.element() as HTMLButtonElement;
  const row = element.closest('li') as HTMLElement;
  const measure = () => ({
    button: element.getBoundingClientRect().height,
    row: row.getBoundingClientRect().height,
  });
  const before = measure();

  await userEvent.click(button);
  await expect.element(page.getByRole('button', { name: 'กำลังเปิด...' })).toBeVisible();
  expect(measure()).toEqual(before);
  // วงหมุนกับข้อความอยู่บรรทัดเดียวกัน: กลางแนวตั้งตรงกัน
  const spinner = element.querySelector('svg') as SVGElement;
  const label = [...element.querySelectorAll('span')].at(-1) as HTMLElement;
  const middle = (rect: DOMRect) => rect.top + rect.height / 2;
  expect(
    Math.abs(middle(spinner.getBoundingClientRect()) - middle(label.getBoundingClientRect())),
  ).toBeLessThanOrEqual(1);
  expect(spinner.getBoundingClientRect().height).toBeLessThanOrEqual(
    label.getBoundingClientRect().height,
  );
});
