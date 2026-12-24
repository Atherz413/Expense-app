import type { AdminStats } from '@expense/shared';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { renderPage, replyToGet } from '@/test/api';
import { AdminOverview } from './admin-overview';

vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);
vi.mock('@/lib/auth/actions', () => ({ logoutAction: vi.fn() }));

const STATS: AdminStats = {
  users: { total: 128, active: 120, suspended: 8 },
  newUsersThisMonth: 14,
  transactionsThisMonth: 3412,
  receipts: { reading: 4, extracted: 12, failed: 9, confirmed: 284 },
  aiSuccessPercent: 97,
  lineLinked: 76,
};

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const show = (reply: unknown) => {
  replyToGet({ '/admin/stats': reply });
  return renderPage(<AdminOverview />);
};

function expectNavigation() {
  expect(screen.getByRole('link', { name: 'ผู้ใช้' }).getAttribute('href')).toBe('/admin/users');
  expect(screen.getByRole('link', { name: 'หมวดตั้งต้น' }).getAttribute('href')).toBe(
    '/admin/default-categories',
  );
  expect(screen.getByRole('button', { name: 'ออกจากระบบ' })).toBeTruthy();
}

test('shows every number', async () => {
  show(STATS);
  const users = await screen.findByRole('region', { name: 'ผู้ใช้ทั้งหมด' });
  expect(users.textContent).toContain('128');
  expect(users.textContent).toContain('ใช้งาน 120');
  expect(users.textContent).toContain('ระงับ 8');
  expect(screen.getByRole('region', { name: 'ผู้ใช้ใหม่เดือนนี้' }).textContent).toContain('14');
  expect(screen.getByRole('region', { name: 'รายการเดือนนี้' }).textContent).toContain('3,412');
  const slips = screen.getByRole('region', { name: 'สลิปตามสถานะ' });
  expect(slips.textContent).toContain('AI อ่านสำเร็จ (เดือนนี้)97%');
  const counts: [string, string][] = [
    ['กำลังอ่าน...', '4'],
    ['รอยืนยัน', '12'],
    ['อ่านไม่สำเร็จ', '9'],
    ['ยืนยันแล้ว', '284'],
  ];
  for (const [label, count] of counts) {
    expect(within(slips).getByText(label).closest('div')?.textContent).toBe(`${label}${count}`);
  }
  expect(screen.getByRole('region', { name: 'ผูก LINE แล้ว' }).textContent).toContain('76');
  expectNavigation();
});

test('shows a dash without a finished slip this month', async () => {
  show({ ...STATS, aiSuccessPercent: null });
  const slips = await screen.findByRole('region', { name: 'สลิปตามสถานะ' });
  expect(slips.textContent).toContain('AI อ่านสำเร็จ (เดือนนี้)—');
});

test('loading keeps the links and logout', () => {
  replyToGet({});
  renderPage(<AdminOverview />);
  expect(screen.getByRole('status', { name: 'กำลังโหลดสถิติ' })).toBeTruthy();
  expectNavigation();
});

test('error can be retried and keeps the links and logout', async () => {
  show(new Error('network'));
  expect(await screen.findByText('ไม่สามารถดึงสถิติได้ กรุณาลองใหม่อีกครั้ง')).toBeTruthy();
  expectNavigation();
  replyToGet({ '/admin/stats': STATS });
  await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
  expect(await screen.findByText('3,412')).toBeTruthy();
});
