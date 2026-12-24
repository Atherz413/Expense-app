import type { AdminUser } from '@expense/shared';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast } from 'sonner';
import { readSearch, readUserStatus } from '@/lib/admin-path';
import { readPage } from '@/lib/history-path';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { clickOn, createLaggingRouter, tick, typeInto } from '@/test/lagging-router';
import { USER_SEARCH_DELAY_MS, UserList } from './user-list';

// useRouter ของ Next คืนตัวเดิมทุก render
const { replace, router } = vi.hoisted(() => {
  const replace = vi.fn();
  return { replace, router: { replace } };
});
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const user = (number: number, override: Partial<AdminUser> = {}): AdminUser => ({
  id: testId(number),
  name: 'มิน',
  email: 'min@example.com',
  role: 'USER',
  status: 'ACTIVE',
  createdAt: '2026-12-02T17:30:00.000Z', // 3 Dec เวลาไทย
  lineLinked: true,
  ...override,
});
const pageOf = (data: AdminUser[], total = data.length, totalPages = 1) => ({
  data,
  total,
  totalPages,
});
const USERS = [
  user(1, { name: 'ต้นกล้า', email: 'tonkla@example.com', role: 'ADMIN' }),
  user(2),
  user(3, { name: 'นัท', email: 'nut@example.com', status: 'SUSPENDED', lineLinked: false }),
];

beforeEach(() => {
  cleanup();
  toast.dismiss();
  vi.resetAllMocks();
});

type Filter = { q?: string; status?: 'ACTIVE' | 'SUSPENDED'; page?: number };
const show = (reply: unknown = pageOf(USERS), filter: Filter = {}) => {
  replyToGet({ '/admin/users': reply });
  return renderPage(<UserList filter={{ page: 1, ...filter }} />);
};
const row = async (name: string) => (await screen.findByText(name)).closest('li') as HTMLElement;

describe('rows', () => {
  test('show name, role, status, email, date and LINE', async () => {
    show();
    const admin = await row('ต้นกล้า');
    expect(admin.textContent).toBe('ต้นกล้าADMINใช้งานtonkla@example.com3 Dec 2026· ผูก LINE แล้ว');
    expect(within(admin).queryByRole('button')).toBeNull();

    const min = await row('มิน');
    expect(min.textContent).toContain('USERใช้งาน');
    expect(within(min).getByRole('button', { name: 'ระงับบัญชี' })).toBeTruthy();

    const nut = await row('นัท');
    expect(nut.textContent).toContain('ระงับnut@example.com3 Dec 2026· ยังไม่ผูก LINE');
    expect(within(nut).getByRole('button', { name: 'เปิดบัญชี' })).toBeTruthy();
  });

  test('asks the api with the filter from the URL', async () => {
    show(pageOf(USERS), { q: 'min', status: 'ACTIVE', page: 2 });
    await row('มิน');
    expect(api.get).toHaveBeenCalledWith('/admin/users', {
      params: { q: 'min', status: 'ACTIVE', page: 2 },
    });
  });
});

describe('suspend and activate', () => {
  test('suspending asks first, then shows a toast', async () => {
    show();
    api.post.mockResolvedValue({ data: user(2, { status: 'SUSPENDED' }) });
    await userEvent.click(within(await row('มิน')).getByRole('button', { name: 'ระงับบัญชี' }));
    const dialog = await screen.findByRole('dialog', { name: 'ระงับบัญชี มิน?' });
    expect(dialog.textContent).toContain('min@example.com · ผู้ใช้จะ login ไม่ได้และหยุดรับแจ้งเตือน LINE');
    expect(api.post).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'ระงับบัญชี' }));
    expect(api.post).toHaveBeenCalledWith(`/admin/users/${testId(2)}/suspend`);
    expect(await screen.findByText('ระงับบัญชี มิน แล้ว')).toBeTruthy();
  });

  test('activating happens at once with a busy button and a toast', async () => {
    show();
    let finish: (value: unknown) => void = () => undefined;
    api.post.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await userEvent.click(within(await row('นัท')).getByRole('button', { name: 'เปิดบัญชี' }));
    expect(api.post).toHaveBeenCalledWith(`/admin/users/${testId(3)}/activate`);
    const busy = within(await row('นัท')).getByRole('button', { name: 'กำลังเปิด...' });
    expect((busy as HTMLButtonElement).disabled).toBe(true);
    finish({ data: user(3) });
    expect(await screen.findByText('เปิดบัญชี นัท แล้ว')).toBeTruthy();
  });

  test('an api refusal shows its message', async () => {
    show();
    api.post.mockRejectedValue(apiError(404, 'ไม่พบผู้ใช้นี้'));
    await userEvent.click(within(await row('นัท')).getByRole('button', { name: 'เปิดบัญชี' }));
    expect(await screen.findByText('ไม่พบผู้ใช้นี้')).toBeTruthy();
  });
});

describe('search and filter', () => {
  test('typing searches after a pause and goes back to page 1', async () => {
    show(pageOf(USERS), { status: 'ACTIVE', page: 3 });
    await userEvent.type(await screen.findByLabelText('ค้นหาชื่อหรืออีเมล'), ' min ');
    await waitFor(() => expect(replace).toHaveBeenCalledOnce(), { timeout: 1500 });
    expect(replace).toHaveBeenCalledWith('/admin/users?q=min&status=ACTIVE', { scroll: false });
  });

  test('choosing a status goes back to page 1', async () => {
    show(pageOf(USERS), { q: 'min', page: 2 });
    await row('มิน');
    await userEvent.click(screen.getByRole('radio', { name: 'ระงับ' }));
    expect(replace).toHaveBeenCalledWith('/admin/users?q=min&status=SUSPENDED', { scroll: false });
  });

  test('no match offers to clear the search and the status', async () => {
    show(pageOf([], 0, 0), { q: 'somchai', status: 'SUSPENDED' });
    expect(await screen.findByText('ไม่พบผู้ใช้ที่ตรงกับการค้นหา')).toBeTruthy();
    expect(screen.getByText('ลองเปลี่ยนคำค้นหาหรือตัวกรองสถานะ')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'ล้างตัวกรอง' }));
    expect(replace).toHaveBeenCalledWith('/admin/users', { scroll: false });
  });

  test('a page past the end goes to the last page', async () => {
    show(pageOf([], 3, 2), { status: 'ACTIVE', page: 3 });
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith('/admin/users?status=ACTIVE&page=2', { scroll: false }),
    );
  });
});

describe('loading and error', () => {
  test('loading keeps the search and filter', () => {
    replyToGet({});
    renderPage(<UserList filter={{ page: 1 }} />);
    expect(screen.getByRole('status', { name: 'กำลังโหลดรายชื่อผู้ใช้' })).toBeTruthy();
    expect(screen.getByLabelText('ค้นหาชื่อหรืออีเมล')).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'สถานะ' })).toBeTruthy();
  });

  test('error can be retried and keeps the search and filter', async () => {
    show(new Error('network'));
    expect(await screen.findByText('ไม่สามารถดึงรายชื่อผู้ใช้ได้ กรุณาลองใหม่อีกครั้ง')).toBeTruthy();
    expect(screen.getByLabelText('ค้นหาชื่อหรืออีเมล')).toBeTruthy();
    replyToGet({ '/admin/users': pageOf(USERS) });
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
    expect(await screen.findByText('ต้นกล้า')).toBeTruthy();
  });
});

describe('the URL changes a moment after each choice', () => {
  const LAG = 500;
  afterEach(() => vi.useRealTimers());

  async function showLagging(initial = '/admin/users', reply: unknown = pageOf(USERS), lag = LAG) {
    vi.useFakeTimers();
    replyToGet({ '/admin/users': reply });
    const lagging = createLaggingRouter(initial, lag);
    replace.mockImplementation(lagging.replace);
    renderPage(
      <lagging.Host>
        {(url) => (
          <UserList
            filter={{
              q: readSearch(url.searchParams.get('q')),
              status: readUserStatus(url.searchParams.get('status')),
              page: readPage(url.searchParams.get('page') ?? undefined),
            }}
          />
        )}
      </lagging.Host>,
    );
    await tick(0);
    return lagging;
  }
  const box = () => screen.getByRole<HTMLInputElement>('searchbox');
  const type = (text: string) => typeInto(box(), text);
  const click = clickOn;
  const search = () => tick(USER_SEARCH_DELAY_MS);
  const settle = () => tick(USER_SEARCH_DELAY_MS + LAG * 2);

  test('keeps typing while the URL catches up with an older search', async () => {
    // URL ตามมาก่อนส่งคำถัดไป
    const router = await showLagging('/admin/users', pageOf(USERS), USER_SEARCH_DELAY_MS / 3);
    await type('มิ');
    await search();
    await type('มิน');
    await tick(USER_SEARCH_DELAY_MS / 2);
    expect(router.url()).toBe('/admin/users?q=มิ');
    expect(box().value).toBe('มิน');
    await settle();
    expect(router.url()).toBe('/admin/users?q=มิน');
    expect(box().value).toBe('มิน');
  });

  test('keeps the text when two searches go out before the URL changes', async () => {
    const router = await showLagging();
    await type('มิ');
    await search();
    await type('มิน');
    await search();
    await type('มินท');
    expect(router.url()).toBe('/admin/users');
    expect(box().value).toBe('มินท');
    await settle();
    expect(router.url()).toBe('/admin/users?q=มินท');
    expect(box().value).toBe('มินท');
  });

  test('keeps a trailing space after the search lands', async () => {
    const router = await showLagging();
    await type('สมชาย ');
    await settle();
    expect(router.url()).toBe('/admin/users?q=สมชาย');
    expect(box().value).toBe('สมชาย ');
    expect(replace).toHaveBeenCalledOnce();
  });

  test('a search then a status before the URL changes keeps both', async () => {
    const router = await showLagging();
    await type('min');
    await search();
    await click(screen.getByRole('radio', { name: 'ระงับ' }));
    await settle();
    expect(router.url()).toBe('/admin/users?q=min&status=SUSPENDED');
    expect(box().value).toBe('min');
  });

  test('a status then a search before the URL changes keeps both', async () => {
    const router = await showLagging();
    await click(screen.getByRole('radio', { name: 'ระงับ' }));
    await type('min');
    await settle();
    expect(router.url()).toBe('/admin/users?q=min&status=SUSPENDED');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'ระงับ' }).checked).toBe(true);
  });

  test('clearing the filters empties the box, even with text not sent yet', async () => {
    const router = await showLagging('/admin/users?q=zzz', pageOf([]));
    await type('zzzx');
    await click(screen.getByRole('button', { name: 'ล้างตัวกรอง' }));
    expect(box().value).toBe('');
    await settle();
    expect(router.url()).toBe('/admin/users');
    expect(box().value).toBe('');
    expect(replace).toHaveBeenCalledOnce();
  });

  test('clearing the filters while a search is on its way drops that search', async () => {
    const router = await showLagging('/admin/users?q=zzz', pageOf([]));
    await type('zzzy');
    await search();
    await click(screen.getByRole('button', { name: 'ล้างตัวกรอง' }));
    await settle();
    expect(router.url()).toBe('/admin/users');
    expect(box().value).toBe('');
  });

  test('back and forward put the box and the status back to the URL', async () => {
    const router = await showLagging();
    await type('มิ');
    await settle();
    router.navigate('/admin/users?q=%E0%B8%A1%E0%B8%B4%E0%B8%99&status=ACTIVE');
    expect(box().value).toBe('มิน');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'ใช้งาน' }).checked).toBe(true);
    router.navigate('/admin/users?q=%E0%B8%A1%E0%B8%B4');
    expect(box().value).toBe('มิ');
    router.navigate('/admin/users');
    expect(box().value).toBe('');
    router.navigate('/admin/users?q=%E0%B8%A1%E0%B8%B4');
    expect(box().value).toBe('มิ');
    await settle();
    expect(replace).toHaveBeenCalledOnce();
  });
});
