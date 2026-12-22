import type { RecurringItemDetail } from '@expense/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { EditRecurring } from './edit-recurring';
import { NewRecurring } from './new-recurring';
import { RecurringDetail } from './recurring-detail';

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const id = testId(1);
const subscription = { id: testId(100), name: 'Subscription', isProtected: false };
const saved: RecurringItemDetail = {
  id,
  name: 'Netflix',
  amount: '419.00',
  cycle: 'MONTHLY',
  dueDay: 15,
  dueMonth: null,
  mode: 'AUTO',
  category: subscription,
  paymentChannel: null,
  openRounds: [],
  history: [],
};
const setReplies = (item?: unknown) => {
  const categories = [{ ...subscription, type: 'EXPENSE', costType: 'FIXED' }];
  replyToGet({
    '/categories': categories,
    '/categories/frequent': categories,
    '/payment-channels': [],
    ...(item !== undefined && { [`/recurring-items/${id}`]: item }),
  });
};

beforeEach(() => {
  vi.resetAllMocks();
  setReplies();
  api.post.mockResolvedValue({ data: saved });
  api.put.mockResolvedValue({ data: saved });
});

const field = (name: string) => screen.findByLabelText<HTMLInputElement>(name);
const press = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name }));
/** ชื่อปุ่ม = ป้าย + ค่าที่เลือก */
const pickDay = async (day: number) => {
  await press(/^วันที่ครบกำหนด/);
  await press(`วันที่ ${day}`);
};
const sent = (call = 0) => api.post.mock.calls[call]?.[1] as Record<string, unknown>;

describe('add', () => {
  const save = () => press('เพิ่มรายการประจำ');
  const fillRequired = async () => {
    await userEvent.type(await field('ชื่อ'), 'Netflix');
    await userEvent.type(await field('จำนวนเงิน'), '419');
    await press('Subscription');
  };

  test('monthly AUTO is the default, then opens the new item', async () => {
    renderPage(<NewRecurring />);
    await fillRequired();
    await pickDay(15);
    await save();
    await waitFor(() => expect(replace).toHaveBeenCalledOnce());
    const { id: newId, ...body } = sent();
    expect(body).toEqual({
      name: 'Netflix',
      amount: '419.00',
      categoryId: subscription.id,
      paymentChannelId: null,
      cycle: 'MONTHLY',
      dueDay: 15,
      dueMonth: null,
      mode: 'AUTO',
    });
    expect(replace).toHaveBeenCalledWith(`/recurring/${String(newId)}`);
    expect(screen.getByText('เพิ่มรายการประจำแล้ว')).toBeTruthy();
  });

  test('every missing field has its own message and nothing is sent', async () => {
    renderPage(<NewRecurring />);
    await save();
    for (const message of ['กรุณากรอกชื่อ', 'กรุณากรอกจำนวนเงิน', 'กรุณาเลือกหมวด', 'กรุณาเลือกวันที่']) {
      expect(await screen.findByText(message)).toBeTruthy();
    }
    expect(api.post).not.toHaveBeenCalled();
  });

  test('yearly needs a month, switching back to monthly drops it', async () => {
    renderPage(<NewRecurring />);
    await fillRequired();
    await userEvent.click(screen.getByRole('radio', { name: 'ทุกปี' }));
    await pickDay(15);
    await save();
    expect(await screen.findByText('กรุณาเลือกเดือน')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();

    await press(/^เดือนที่ครบกำหนด/);
    await press('Dec');
    expect(screen.queryByText('กรุณาเลือกเดือน')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'ทุกเดือน' }));
    expect(screen.queryByRole('button', { name: /^เดือนที่ครบกำหนด/ })).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'ทุกปี' }));
    await save();
    await waitFor(() => expect(api.post).toHaveBeenCalledOnce());
    expect(sent()).toMatchObject({ cycle: 'YEARLY', dueDay: 15, dueMonth: 12 });
  });

  test('days that some months do not have are explained', async () => {
    const note = 'เดือนที่ไม่มีวันนี้ใช้วันสุดท้ายของเดือน';
    renderPage(<NewRecurring />);
    await pickDay(28);
    expect(screen.queryByText(note)).toBeNull();
    await pickDay(29);
    expect(screen.getByText(note)).toBeTruthy();
  });

  test('yearly explains only days that the chosen month does not always have', async () => {
    const note = 'เดือนที่ไม่มีวันนี้ใช้วันสุดท้ายของเดือน';
    const pickMonth = async (name: string) => {
      await press(/^เดือนที่ครบกำหนด/);
      await press(name);
    };
    renderPage(<NewRecurring />);
    await userEvent.click(screen.getByRole('radio', { name: 'ทุกปี' }));
    await pickDay(31);
    expect(screen.queryByText(note), 'no month yet').toBeNull();
    const cases: [month: string, day: number, explained: boolean][] = [
      ['Dec', 31, false],
      ['Feb', 28, false],
      ['Feb', 29, true],
      ['Apr', 30, false],
      ['Apr', 31, true],
      ['Jun', 31, true],
      ['Sep', 31, true],
      ['Nov', 31, true],
    ];
    for (const [month, day, explained] of cases) {
      await pickMonth(month);
      await pickDay(day);
      expect(screen.queryByText(note) !== null, `${month} ${day}`).toBe(explained);
    }
  });

  test('reminder mode', async () => {
    renderPage(<NewRecurring />);
    await fillRequired();
    await pickDay(10);
    await userEvent.click(screen.getByRole('radio', { name: 'เตือนให้จ่าย' }));
    await save();
    await waitFor(() => expect(sent()).toMatchObject({ mode: 'REMIND' }));
  });

  test('a duplicate name shows under the name field, saving again keeps the id', async () => {
    api.post.mockRejectedValueOnce(apiError(409, 'ชื่อนี้ถูกใช้แล้ว', 'name'));
    renderPage(<NewRecurring />);
    await fillRequired();
    await pickDay(15);
    await save();
    expect((await screen.findByText('ชื่อนี้ถูกใช้แล้ว')).getAttribute('role')).toBe('alert');
    expect(replace).not.toHaveBeenCalled();
    await userEvent.type(await field('ชื่อ'), ' 2');
    await save();
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    expect(sent(1)).toMatchObject({ id: sent(0).id, name: 'Netflix 2' });
  });
});

describe('edit', () => {
  test('starts from the saved values and returns to the detail page', async () => {
    setReplies({ ...saved, cycle: 'YEARLY', dueDay: 31, dueMonth: 12, mode: 'REMIND' });
    renderPage(<EditRecurring id={id} />);
    expect((await field('ชื่อ')).value).toBe('Netflix');
    expect((await field('จำนวนเงิน')).value).toBe('419.00');
    expect(screen.getByRole('button', { name: /^เดือนที่ครบกำหนด/ }).textContent).toBe('Dec');
    expect(screen.getByRole('button', { name: /^วันที่ครบกำหนด/ }).textContent).toBe('วันที่ 31');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'เตือนให้จ่าย' }).checked).toBe(true);
    await press(/^วันที่ครบกำหนด/);
    const dialog = screen.getByRole('dialog', { name: 'เลือกวันที่' });
    expect(within(dialog).getAllByRole('button', { name: /^วันที่ / })).toHaveLength(31);
    expect(
      within(dialog).getByRole('button', { name: 'วันที่ 31' }).getAttribute('aria-pressed'),
    ).toBe('true');
    await press('วันที่ 20');
    await press('บันทึกการแก้ไข');
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/recurring/${id}`));
    expect(api.put).toHaveBeenCalledExactlyOnceWith(`/recurring-items/${id}`, {
      name: 'Netflix',
      amount: '419.00',
      categoryId: subscription.id,
      paymentChannelId: null,
      cycle: 'YEARLY',
      dueDay: 20,
      dueMonth: 12,
      mode: 'REMIND',
    });
    expect(screen.getByText('บันทึกการแก้ไขแล้ว')).toBeTruthy();
  });

  test('waits for the latest values instead of starting from remembered ones', async () => {
    setReplies({ ...saved, amount: '419.00' });
    let isEditing = false;
    // หน้ารายละเอียดเปิดก่อน ข้อมูลจึงถูกจำไว้ แล้วราคาถูกแก้จากอีกเครื่อง
    const Pages = () => (isEditing ? <EditRecurring id={id} /> : <RecurringDetail id={id} />);
    const client = new QueryClient();
    const page = () => (
      <QueryClientProvider client={client}>
        <Pages key={String(isEditing)} />
      </QueryClientProvider>
    );
    const { rerender } = render(page());
    await screen.findByText('฿419.00');
    setReplies({ ...saved, amount: '499.00' });
    isEditing = true;
    rerender(page());
    expect((await field('จำนวนเงิน')).value).toBe('499.00');
  });

  test('loading', () => {
    renderPage(<EditRecurring id={id} />);
    expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
  });

  test('not found and failed loads are different', async () => {
    setReplies(apiError(404, 'ไม่พบรายการประจำ'));
    const { unmount } = renderPage(<EditRecurring id={id} />);
    expect(await screen.findByText('ไม่พบรายการประจำนี้')).toBeTruthy();
    unmount();
    setReplies(new Error('network'));
    renderPage(<EditRecurring id={id} />);
    expect(await screen.findByText('โหลดข้อมูลไม่สำเร็จ')).toBeTruthy();
  });
});
