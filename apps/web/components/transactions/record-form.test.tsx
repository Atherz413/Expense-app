import { type Category, todayInBangkok } from '@expense/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { RecordForm } from './record-form';

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const category = (number: number, name: string, type: Category['type'] = 'EXPENSE'): Category => ({
  id: testId(number),
  name,
  type,
  costType: type === 'EXPENSE' ? 'FLEXIBLE' : null,
  isProtected: name === 'ไม่ระบุหมวด',
});
const EXPENSES = ['มื้อหลัก', 'เดินทาง', 'ขนม', 'เครื่องดื่ม', 'ช้อปปิ้ง', 'สุขภาพ'].map((name, index) =>
  category(index + 1, name),
);
const INCOMES = [category(11, 'เงินเดือน', 'INCOME')];
const UNCATEGORIZED = [category(21, 'ไม่ระบุหมวด'), category(22, 'ไม่ระบุหมวด', 'INCOME')];
const kbank = { id: testId(31), name: 'KBank' };

beforeEach(() => {
  vi.resetAllMocks();
  setData({ channels: [kbank] });
  api.post.mockResolvedValue({ data: saved });
});

const saved = {
  id: testId(99),
  type: 'EXPENSE',
  amount: '65.00',
  date: '2026-12-17',
  note: null,
  source: 'MANUAL',
  recurringItemId: null,
  receiptId: null,
  category: { id: testId(1), name: 'มื้อหลัก', isProtected: false },
  paymentChannel: null,
};

function setData({ channels }: { channels: unknown }) {
  api.get.mockReset();
  replyToGet({
    '/categories': [...EXPENSES, ...INCOMES, ...UNCATEGORIZED],
    '/payment-channels': channels,
  });
  const reply = api.get.getMockImplementation() as (path: string) => Promise<unknown>;
  api.get.mockImplementation((path: string, config?: { params?: { type?: string } }) =>
    path === '/categories/frequent'
      ? Promise.resolve({
          data: config?.params?.type === 'INCOME' ? INCOMES : EXPENSES.slice(0, 5),
        })
      : reply(path),
  );
}

const show = () => renderPage(<RecordForm returnTo="/history" />);
const amount = () => screen.getByLabelText<HTMLInputElement>('จำนวนเงิน');
const chip = (name: string) => screen.findByRole('button', { name });
const press = async (name: string) => userEvent.click(await chip(name));
const save = () => press('บันทึกรายการ');
const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sent = () => api.post.mock.calls[0]?.[1] as Record<string, unknown>;

test('an amount, one category and save are enough', async () => {
  show();
  await userEvent.type(amount(), '65');
  await press('มื้อหลัก');
  await save();
  await waitFor(() => expect(replace).toHaveBeenCalledWith('/history'));
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/transactions', {
    id: expect.stringMatching(UUID_V7) as string,
    type: 'EXPENSE',
    amount: '65.00',
    date: todayInBangkok(),
    categoryId: testId(1),
    paymentChannelId: null,
    note: null,
  });
  expect(screen.getByText('บันทึกรายการแล้ว')).toBeTruthy();
});

// spec ข้อ 11 "กดบันทึกซ้ำ": ส่งใหม่ด้วย id เดิม api จึงไม่สร้างรายการซ้ำ
test('saving again after a failure sends the same id, a new form gets a new one', async () => {
  api.post.mockRejectedValueOnce(new Error('timeout')).mockResolvedValue({ data: saved });
  const { unmount } = show();
  await userEvent.type(amount(), '65');
  await press('มื้อหลัก');
  await save();
  await waitFor(() => expect(api.post).toHaveBeenCalledOnce());
  await save();
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
  const [first, second] = api.post.mock.calls.map(([, body]) => (body as { id: string }).id);
  expect(second).toBe(first);
  unmount();

  show();
  await userEvent.type(amount(), '65');
  await press('มื้อหลัก');
  await save();
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(3));
  expect((api.post.mock.calls[2]?.[1] as { id: string }).id).not.toBe(first);
});

test('leaving while it is still saving does not pull you back later', async () => {
  let finish: (value: unknown) => void = () => undefined;
  api.post.mockReturnValue(new Promise((resolve) => (finish = resolve)));
  const { unmount } = show();
  await userEvent.type(amount(), '65');
  await press('มื้อหลัก');
  await save();
  unmount();
  finish({ data: saved });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(api.post).toHaveBeenCalledOnce();
  expect(replace).not.toHaveBeenCalled();
});

test('an empty form shows what is missing under each field', async () => {
  show();
  await save();
  expect(await screen.findByText('กรุณากรอกจำนวนเงิน')).toBeTruthy();
  expect(screen.getByText('กรุณาเลือกหมวด')).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
});

describe('category', () => {
  test('switching the type clears it', async () => {
    show();
    await userEvent.type(amount(), '65');
    await press('มื้อหลัก');
    await userEvent.click(screen.getByRole('radio', { name: 'รายรับ' }));
    expect(await chip('เงินเดือน')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'มื้อหลัก' })).toBeNull();
    await save();
    expect(await screen.findByText('กรุณาเลือกหมวด')).toBeTruthy();
  });

  test('one outside the 5 buttons replaces the label of the last button', async () => {
    show();
    await press('ทั้งหมด');
    const dialog = within(screen.getByRole('dialog', { name: 'เลือกหมวด' }));
    expect(dialog.queryByText('ไม่ระบุหมวด')).toBeNull();
    expect(dialog.queryByText('เงินเดือน')).toBeNull();
    await userEvent.click(dialog.getByRole('button', { name: 'สุขภาพ' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect((await chip('สุขภาพ')).getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('button', { name: 'ทั้งหมด' })).toBeNull();
  });
});

describe('channel', () => {
  const channelField = () => screen.getByLabelText('ช่องทางชำระเงิน');

  test('can be chosen and cleared again', async () => {
    show();
    expect(channelField().textContent).toBe('ไม่ระบุ');
    await userEvent.click(channelField());
    await press('KBank');
    expect(channelField().textContent).toBe('KBank');
    await userEvent.click(channelField());
    await press('ไม่ระบุ');
    expect(channelField().textContent).toBe('ไม่ระบุ');
  });

  test('a new one is added without losing the form, and is chosen right away', async () => {
    setData({ channels: [] });
    show();
    await userEvent.type(amount(), '65');
    // ฟอร์มต้องพร้อมบันทึก ไม่งั้นจะไม่เห็นว่าการเพิ่มช่องทางไปกดบันทึกรายการด้วย
    await press('มื้อหลัก');
    await userEvent.click(channelField());
    expect(await screen.findByText('ยังไม่มีช่องทางจ่าย')).toBeTruthy();
    await press('เพิ่มช่องทาง');

    api.post.mockResolvedValueOnce({ data: kbank });
    const dialog = within(screen.getByRole('dialog', { name: 'เพิ่มช่องทาง' }));
    await userEvent.type(dialog.getByLabelText('ชื่อช่องทาง'), 'KBank');
    setData({ channels: [kbank] });
    await userEvent.click(dialog.getByRole('button', { name: 'เพิ่มช่องทาง' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(channelField().textContent).toBe('KBank');
    expect(amount().value).toBe('65.00');
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/payment-channels', { name: 'KBank' });
    expect(replace).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(channelField()));
  });

  test('one that was deleted elsewhere is explained under the field', async () => {
    const message = 'ไม่พบช่องทางนี้ กรุณาเลือกใหม่';
    api.post.mockRejectedValue(apiError(400, message, 'paymentChannelId'));
    show();
    await userEvent.type(amount(), '65');
    await press('มื้อหลัก');
    await save();
    expect(await screen.findByText(message)).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });
});

test.each([
  ['1,234.50', '1,234.50', '1234.50'],
  ['฿1,234.50 ', '1,234.50', '1234.50'],
  ['.5', '0.50', '0.50'],
  ['065', '65.00', '65.00'],
])('pasting the amount %s shows %s and sends %s', async (pasted, shown, expected) => {
  show();
  await press('มื้อหลัก');
  await userEvent.click(amount());
  await userEvent.paste(pasted);
  await userEvent.tab();
  expect(amount().value).toBe(shown);
  await save();
  await waitFor(() => expect(api.post).toHaveBeenCalled());
  expect(sent().amount).toBe(expected);
});

// ค่าที่เปลี่ยนตอน focus ทำให้ข้อความที่เลือกไว้หลุด พิมพ์ทับแล้วเลขใหม่ไปต่อท้ายเลขเดิม
test('focusing the amount does not change it, so a new amount replaces the old one', async () => {
  show();
  await userEvent.type(amount(), '1234.5');
  await userEvent.tab();
  expect(amount().value).toBe('1,234.50');
  // Tab เข้าช่องแล้วเบราว์เซอร์เลือกข้อความทั้งหมดให้
  await userEvent.tab({ shift: true });
  expect(amount().value).toBe('1,234.50');
  await userEvent.keyboard('99');
  await userEvent.tab();
  expect(amount().value).toBe('99.00');
});

test('counts the note and stops at 200 characters', async () => {
  show();
  await userEvent.click(screen.getByLabelText('บันทึกช่วยจำ'));
  await userEvent.paste('ก'.repeat(201));
  expect(screen.getByText('201 / 200')).toBeTruthy();
  await save();
  expect(await screen.findByText('หมายเหตุยาวเกิน 200 ตัวอักษร')).toBeTruthy();
});
