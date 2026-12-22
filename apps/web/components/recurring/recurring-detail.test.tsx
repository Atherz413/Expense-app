import type { RecurringItemDetail } from '@expense/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { RecurringDetail } from './recurring-detail';

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const id = testId(1);
const PATH = `/recurring-items/${id}`;
const kbank = { id: testId(31), name: 'KBank' };
const bill: RecurringItemDetail = {
  id,
  name: 'ค่าไฟ',
  amount: '1250.00',
  cycle: 'MONTHLY',
  dueDay: 15,
  dueMonth: null,
  mode: 'REMIND',
  category: { id: testId(100), name: 'ค่าน้ำค่าไฟ', isProtected: false },
  paymentChannel: kbank,
  openRounds: [{ id: testId(11), dueDate: '2026-12-25', status: 'UPCOMING' }],
  history: [
    {
      id: testId(12),
      dueDate: '2026-11-15',
      status: 'PAID',
      amount: '1180.00',
      transactionId: testId(51),
    },
    {
      id: testId(13),
      dueDate: '2026-10-15',
      status: 'SKIPPED',
      amount: null,
      transactionId: null,
    },
  ],
};
const netflix: RecurringItemDetail = {
  ...bill,
  name: 'Netflix',
  amount: '419.00',
  mode: 'AUTO',
  history: [
    ...bill.history.slice(0, 1),
    { ...bill.history[0]!, id: testId(14), dueDate: '2026-10-15', transactionId: testId(52) },
  ],
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-21T05:00:00Z'), toFake: ['Date'] });
  vi.resetAllMocks();
});
afterEach(() => {
  // toast อยู่นอก React ไม่ปิดจะค้างไปถึง test ถัดไป
  toast.dismiss();
  vi.useRealTimers();
});

const reply = (item: unknown) => replyToGet({ [PATH]: item, '/payment-channels': [kbank] });
function show(item: unknown) {
  reply(item);
  return renderPage(<RecurringDetail id={id} />);
}
const press = async (name: string, inside: HTMLElement = document.body) =>
  userEvent.click(await within(inside).findByRole('button', { name }));
const round = (name: string) => screen.findByRole('region', { name });
const dialog = () => screen.findByRole('dialog');

describe('page', () => {
  test('header, current round and history', async () => {
    show(bill);
    const current = await round('รอบปัจจุบัน 25 Dec 2026');
    expect(current.textContent).toContain('รอครบกำหนด');
    expect(screen.getByRole('heading', { name: 'ค่าไฟ' })).toBeTruthy();
    expect(screen.getByText('฿1,250.00')).toBeTruthy();
    expect(screen.getByText('ทุกเดือน วันที่ 15')).toBeTruthy();

    const history = screen.getByRole('region', { name: 'ประวัติรอบที่ผ่านมา' });
    const paid = within(history).getByRole('link');
    expect(paid.getAttribute('href')).toBe(`/history/${testId(51)}`);
    // ยอดของรายการที่ลงจริง ไม่ใช่ยอดปัจจุบันของแม่แบบ
    expect(paid.textContent).toBe('15 Nov 2026฿1,180.00จ่ายแล้ว');
    // รอบที่ข้ามไม่มีรายการให้เปิด จึงไม่เป็นลิงก์
    expect(within(history).getAllByRole('listitem')[1]?.textContent).toBe(
      '15 Oct 2026ไม่ได้ลงบัญชีข้ามแล้ว',
    );
    expect(within(history).queryByRole('button', { name: 'ไม่ได้ตัด' })).toBeNull();
    expect(screen.getByRole('link', { name: 'แก้ไข' }).getAttribute('href')).toBe(
      `/recurring/${id}/edit`,
    );
  });

  test('a new item has no history section', async () => {
    show({ ...bill, history: [] });
    await round('รอบปัจจุบัน 25 Dec 2026');
    expect(screen.queryByText('ประวัติรอบที่ผ่านมา')).toBeNull();
  });

  test('several unpaid rounds can all be paid or skipped', async () => {
    show({
      ...bill,
      openRounds: [
        { id: testId(21), dueDate: '2026-11-15', status: 'OVERDUE' },
        { id: testId(22), dueDate: '2026-12-15', status: 'OVERDUE' },
        { id: testId(23), dueDate: '2027-01-15', status: 'UPCOMING' },
      ],
    });
    for (const name of [
      'รอบที่ค้างจ่าย 15 Nov 2026',
      'รอบที่ค้างจ่าย 15 Dec 2026',
      'รอบถัดไป 15 Jan 2027',
    ]) {
      const card = await round(name);
      expect(within(card).getByRole('button', { name: 'จ่ายแล้ว' })).toBeTruthy();
      expect(within(card).getByRole('button', { name: 'ข้ามรอบนี้' })).toBeTruthy();
    }
    // ปุ่มหลักมีใบเดียวคือบิลเก่าสุด (design-system 8.6 #1)
    const primary = screen
      .getAllByRole('button', { name: 'จ่ายแล้ว' })
      .map((button) => button.className.includes('text-primary-foreground'));
    expect(primary).toEqual([true, false, false]);

    api.post.mockResolvedValue({ data: {} });
    await press('จ่ายแล้ว', await round('รอบที่ค้างจ่าย 15 Dec 2026'));
    expect((await dialog()).textContent).toContain('ค่าไฟ · รอบ 15 Dec 2026');
    await press('บันทึกการจ่าย');
    await waitFor(() => expect(api.post).toHaveBeenCalledOnce());
    expect(api.post.mock.calls[0]?.[0]).toBe(`/recurring-occurrences/${testId(22)}/pay`);
  });

  test('AUTO has no buttons on the coming round, but an old unpaid bill still does', async () => {
    show({
      ...netflix,
      openRounds: [
        { id: testId(21), dueDate: '2026-12-15', status: 'OVERDUE' },
        { id: testId(23), dueDate: '2027-01-15', status: 'UPCOMING' },
      ],
    });
    const next = await round('รอบถัดไป 15 Jan 2027');
    expect(next.textContent).toContain('ระบบจะลงบัญชีให้เมื่อถึงวันครบกำหนด');
    expect(within(next).queryByRole('button')).toBeNull();
    const old = await round('รอบที่ค้างจ่าย 15 Dec 2026');
    expect(within(old).getByRole('button', { name: 'จ่ายแล้ว' })).toBeTruthy();
  });

  test('loading, failed and not found', async () => {
    const loading = show(new Promise(() => undefined));
    expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
    loading.unmount();
    const failed = show(new Error('network'));
    expect(await screen.findByText('โหลดข้อมูลไม่สำเร็จ')).toBeTruthy();
    reply(bill);
    await press('ลองใหม่');
    expect(await screen.findByRole('heading', { name: 'ค่าไฟ' })).toBeTruthy();
    failed.unmount();
    show(apiError(404, 'ไม่พบรายการประจำ'));
    expect(await screen.findByText('ไม่พบรายการประจำนี้')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'กลับไปรายการประจำ' }).getAttribute('href')).toBe(
      '/recurring',
    );
  });
});

test('an item deleted on another device stops showing the remembered copy', async () => {
  api.post.mockRejectedValue(apiError(404, 'ไม่พบรอบนี้'));
  show(bill);
  await press('ข้ามรอบนี้');
  reply(apiError(404, 'ไม่พบรายการประจำ'));
  await press('ข้ามรอบนี้', await dialog());
  expect(await screen.findByText('ไม่พบรายการประจำนี้')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'ค่าไฟ' })).toBeNull();
});

describe('pay', () => {
  test('starts from the saved amount, today and channel, then reloads the page', async () => {
    api.post.mockResolvedValue({ data: {} });
    show(bill);
    await press('จ่ายแล้ว');
    const form = await dialog();
    expect(within(form).getByLabelText<HTMLInputElement>('จำนวนเงิน').value).toBe('1,250.00');
    expect(form.textContent).toContain('21 Dec 2026');
    expect(form.textContent).toContain('KBank');
    expect(form.textContent).not.toContain('(ไม่บังคับ)');
    const amount = within(form).getByLabelText('จำนวนเงิน');
    await userEvent.clear(amount);
    await userEvent.type(amount, '1302.5');
    reply({
      ...bill,
      openRounds: [{ id: testId(15), dueDate: '2027-01-15', status: 'UPCOMING' }],
    });
    await press('บันทึกการจ่าย', form);
    expect(await screen.findByText('บันทึกการจ่ายแล้ว')).toBeTruthy();
    expect(api.post).toHaveBeenCalledExactlyOnceWith(`/recurring-occurrences/${testId(11)}/pay`, {
      amount: '1302.50',
      date: '2026-12-21',
      paymentChannelId: kbank.id,
    });
    expect(await round('รอบปัจจุบัน 15 Jan 2027')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('a failed payment keeps the form and can be sent again', async () => {
    api.post.mockRejectedValueOnce(new Error('timeout')).mockResolvedValue({ data: {} });
    show(bill);
    await press('จ่ายแล้ว');
    await press('บันทึกการจ่าย');
    expect(await screen.findByText('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่')).toBeTruthy();
    expect(await dialog()).toBeTruthy();
    await press('บันทึกการจ่าย');
    expect(await screen.findByText('บันทึกการจ่ายแล้ว')).toBeTruthy();
    expect(api.post).toHaveBeenCalledTimes(2);
  });
});

test('skip asks first, cancel sends nothing', async () => {
  api.post.mockResolvedValue({ data: '' });
  show(bill);
  await press('ข้ามรอบนี้');
  expect((await dialog()).textContent).toContain('ค่าไฟ · 25 Dec 2026 · ไม่ลงบัญชีรอบนี้');
  await press('ยกเลิก');
  expect(api.post).not.toHaveBeenCalled();
  await press('ข้ามรอบนี้');
  await press('ข้ามรอบนี้', await dialog());
  expect(await screen.findByText('ข้ามรอบแล้ว')).toBeTruthy();
  expect(api.post).toHaveBeenCalledExactlyOnceWith(`/recurring-occurrences/${testId(11)}/skip`);
});

test('only the latest AUTO payment can be marked as not charged', async () => {
  api.post.mockResolvedValue({ data: '' });
  show(netflix);
  const history = await round('ประวัติรอบที่ผ่านมา');
  expect(within(history).getAllByRole('button', { name: 'ไม่ได้ตัด' })).toHaveLength(1);
  await press('ไม่ได้ตัด', history);
  const confirm = await dialog();
  expect(confirm.textContent).toContain('Netflix ไม่ได้ตัดรอบนี้?');
  expect(confirm.textContent).toContain('ลบรายการ −฿1,180.00 ที่ระบบลงให้เมื่อ 15 Nov 2026');
  await press('ไม่ได้ตัด', confirm);
  expect(await screen.findByText('ลบรายการที่ลงไว้แล้ว')).toBeTruthy();
  expect(api.post).toHaveBeenCalledExactlyOnceWith(
    `/recurring-occurrences/${testId(12)}/not-charged`,
  );
});

test('delete says past transactions stay, then goes back to the list', async () => {
  api.delete.mockResolvedValue({ data: '' });
  show(bill);
  await press('ลบรายการประจำ');
  const confirm = await dialog();
  expect(confirm.textContent).toContain('ค่าไฟ · ฿1,250.00 · ทุกเดือน วันที่ 15');
  expect(confirm.textContent).toContain('รายการที่ลงบัญชีไปแล้วยังอยู่');
  await press('ลบรายการประจำ', confirm);
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/recurring'));
  expect(api.delete).toHaveBeenCalledExactlyOnceWith(PATH);
  // ไม่โหลดรายการที่เพิ่งลบซ้ำ ไม่งั้นขึ้น "ไม่พบ" แวบหนึ่ง
  expect(api.get.mock.calls.filter(([path]) => path === PATH)).toHaveLength(1);
});
