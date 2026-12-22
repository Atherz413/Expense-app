import '@/app/globals.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import { HistoryView } from '@/components/history/history-view';
import { HomeScreen } from '@/components/home/home-screen';
import { PageShell } from '@/components/layout/page-shell';
import { defaultFilters } from '@/lib/history-path';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api/client', () => ({ apiClient: { get } }));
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

/** ข้อมูลที่ยาวและยอดใหญ่สุดที่เป็นไปได้ เพื่อหาจุดที่ดันหน้าให้กว้างเกินจอ */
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
