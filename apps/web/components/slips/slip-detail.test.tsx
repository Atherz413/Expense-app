import type { ReceiptDetail } from '@expense/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast } from 'sonner';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { tick } from '@/test/lagging-router';
import { SlipDetail } from './slip-detail';

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const id = testId(1);
const FOOD = {
  id: testId(100),
  name: 'มื้อหลัก',
  type: 'EXPENSE',
  costType: 'FLEXIBLE',
  isProtected: false,
};
const SALARY = {
  id: testId(101),
  name: 'เงินเดือน',
  type: 'INCOME',
  costType: null,
  isProtected: false,
};
/** AI อ่านได้ครบทุกช่อง */
const slip: ReceiptDetail = {
  id,
  status: 'EXTRACTED',
  amount: '1250.00',
  createdAt: '2026-12-10T17:30:00.000Z', // 11 Dec เวลาไทย
  transactionId: null,
  aiDate: '2026-12-01',
  aiMerchant: 'ร้านทดสอบ',
  aiCategoryId: FOOD.id,
  retriesLeft: 3,
};
const EMPTY = { amount: null, aiDate: null, aiMerchant: null, aiCategoryId: null };
const reading: ReceiptDetail = { ...slip, ...EMPTY, status: 'PROCESSING' };
const failed: ReceiptDetail = { ...slip, ...EMPTY, status: 'FAILED' };
const confirmed: ReceiptDetail = { ...slip, status: 'CONFIRMED', transactionId: testId(9) };
const urlOf = (signature: string) => ({
  url: `https://r2.test/slip.jpg?X-Amz-Signature=${signature}`,
  expiresAt: '2026-12-23T05:40:00.000Z',
});

beforeEach(() => {
  cleanup();
  // sonner จำ toast ข้าม test
  toast.dismiss();
  vi.resetAllMocks();
});

const reply = (receipt: unknown, image: unknown = urlOf('one')) =>
  replyToGet({
    [`/receipts/${id}`]: receipt,
    [`/receipts/${id}/image-url`]: image,
    '/categories': [FOOD, SALARY],
    '/categories/frequent': [FOOD],
    '/payment-channels': [],
  });
const show = (receipt: unknown = slip, image?: unknown) => {
  reply(receipt, image);
  return renderPage(<SlipDetail id={id} />);
};
/** จำนวนครั้งที่ขอ path นี้ */
const asked = (path: string) => api.get.mock.calls.filter(([called]) => called === path).length;
const picture = () => screen.findByRole<HTMLImageElement>('img', { name: 'รูปสลิป' });
const saveButton = () => screen.findByRole<HTMLButtonElement>('button', { name: 'บันทึกรายการ' });
const amount = () => screen.getByLabelText<HTMLInputElement>('จำนวนเงิน');
const note = () => screen.getByLabelText<HTMLTextAreaElement>('บันทึกช่วยจำ');
const TITLE = (name: string) => screen.findByRole('heading', { level: 1, name });
const deleteButton = () => screen.findByRole('button', { name: 'ลบสลิป' });
const IMAGE_ERROR = 'ไม่สามารถเปิดรูปสลิปได้ กรุณาลองใหม่อีกครั้ง';

test('shows a skeleton while loading', () => {
  api.get.mockReturnValue(new Promise(() => undefined));
  renderPage(<SlipDetail id={id} />);
  expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
});

test('a CONFIRMED slip shows the image, upload date and status without leaking the page address', async () => {
  show(confirmed);
  const image = await picture();
  expect(image.getAttribute('src')).toBe(urlOf('one').url);
  expect(image.getAttribute('referrerpolicy')).toBe('no-referrer');
  expect(screen.getByText('อัปโหลดเมื่อ 11 Dec 2026')).toBeTruthy();
  expect(screen.getByText('ยืนยันแล้ว')).toBeTruthy();
  expect(await TITLE('สลิป')).toBeTruthy();
});

test.each([400, 404])('%i says the slip was not found', async (status) => {
  show(apiError(status, 'ไม่พบสลิปนี้'));
  expect(await screen.findByText('ไม่พบสลิปนี้')).toBeTruthy();
  const back = screen.getByRole('link', { name: 'กลับไปหน้าสลิป' });
  expect(back.getAttribute('href')).toBe('/slips');
});

test('other errors can be retried', async () => {
  show(new Error('network'));
  expect(await screen.findByText('ไม่สามารถดึงสลิปได้ กรุณาลองใหม่อีกครั้ง')).toBeTruthy();
  replyToGet({ [`/receipts/${id}`]: slip, [`/receipts/${id}/image-url`]: urlOf('one') });
  await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
  expect(await saveButton()).toBeTruthy();
});

test('an image that does not open, such as an expired link, gets a new link on retry', async () => {
  show(confirmed);
  fireEvent.error(await picture());
  expect(await screen.findByText(IMAGE_ERROR)).toBeTruthy();
  replyToGet({ [`/receipts/${id}/image-url`]: urlOf('two') });
  await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
  await waitFor(async () => expect((await picture()).src).toBe(urlOf('two').url));
});

test('when storage is down the slip can still be saved or deleted', async () => {
  show(slip, apiError(503, 'ที่เก็บรูปใช้งานไม่ได้ชั่วคราว'));
  expect(await deleteButton()).toBeTruthy();
  expect((await saveButton()).disabled).toBe(false);
  await userEvent.click(screen.getByRole('button', { name: /แตะเพื่อขยายดูสลิป/ }));
  expect(await screen.findByText(IMAGE_ERROR)).toBeTruthy();
});

test('deleting asks first, then returns to the list', async () => {
  api.delete.mockResolvedValue({});
  show();
  await userEvent.click(await deleteButton());
  const dialog = within(await screen.findByRole('dialog', { name: 'ลบสลิปนี้?' }));
  expect(dialog.getByText('อัปโหลดเมื่อ 11 Dec 2026')).toBeTruthy();
  expect(api.delete).not.toHaveBeenCalled();
  await userEvent.click(dialog.getByRole('button', { name: 'ลบสลิป' }));
  expect(await screen.findByText('ลบสลิปแล้ว')).toBeTruthy();
  expect(api.delete).toHaveBeenCalledWith(`/receipts/${id}`);
  expect(replace).toHaveBeenCalledWith('/slips');
});

test('a slip confirmed meanwhile cannot be deleted: the button goes away', async () => {
  api.delete.mockRejectedValue(apiError(409, 'สลิปนี้ยืนยันแล้ว ลบได้จากรายการที่ผูกอยู่'));
  show();
  await userEvent.click(await deleteButton());
  reply(confirmed);
  const dialog = within(await screen.findByRole('dialog'));
  await userEvent.click(dialog.getByRole('button', { name: 'ลบสลิป' }));
  expect(await screen.findByText('สลิปนี้ยืนยันแล้ว ลบได้จากรายการที่ผูกอยู่')).toBeTruthy();
  await waitFor(() => expect(screen.queryByRole('button', { name: 'ลบสลิป' })).toBeNull());
  expect(replace).not.toHaveBeenCalled();
});

test('a CONFIRMED slip has no delete button', async () => {
  show(confirmed);
  expect(await picture()).toBeTruthy();
  expect(screen.getByText('ยืนยันแล้ว')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'ลบสลิป' })).toBeNull();
});

describe('being read', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const READING = 'กำลังอ่านสลิป...';

  test.each(['UPLOADED', 'PROCESSING'] as const)('%s says it is being read', async (status) => {
    show({ ...reading, status });
    await tick(50);
    expect(screen.getByText(READING)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'ยืนยันสลิป' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'ลบสลิป' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'บันทึกรายการ' })).toBeNull();
  });

  test('polling never asks for a new image link and keeps the same picture', async () => {
    show(reading);
    await tick(50);
    const image = screen.getByRole('img', { name: 'รูปสลิป' });
    await tick(10_100);
    expect(asked(`/receipts/${id}`)).toBe(6);
    expect(asked(`/receipts/${id}/image-url`)).toBe(1);
    expect(screen.getByRole('img', { name: 'รูปสลิป' })).toBe(image);

    reply(slip, urlOf('two'));
    await tick(2050);
    expect(screen.getByText('AI กรอกให้แล้ว ตรวจก่อนบันทึก')).toBeTruthy();
    expect(asked(`/receipts/${id}/image-url`)).toBe(1);
    const sources = [...document.querySelectorAll('img')].map((img) => img.getAttribute('src'));
    expect(sources).toEqual([urlOf('one').url]);
    await tick(10_000);
    expect(asked(`/receipts/${id}`)).toBe(7);
  });

  test.each([
    ['a lost connection', new AxiosError('Network Error', 'ERR_NETWORK')],
    ['429', apiError(429, 'ส่งคำขอถี่เกินไป')],
  ])('%s while polling shows no toast and goes on by itself', async (_name, error) => {
    show(reading);
    await tick(50);
    reply(error);
    await tick(10_100);
    expect(asked(`/receipts/${id}`)).toBe(6);
    expect(screen.getByText(READING)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    reply(slip);
    await tick(2050);
    expect(screen.getByText('AI กรอกให้แล้ว ตรวจก่อนบันทึก')).toBeTruthy();
  });

  test('a slip deleted elsewhere is explained and polling stops', async () => {
    show(reading);
    await tick(50);
    reply(apiError(404, 'ไม่พบสลิปนี้'));
    await tick(10_000);
    expect(screen.getByText('ไม่พบสลิปนี้')).toBeTruthy();
    expect(asked(`/receipts/${id}`)).toBe(2);
  });
});

describe('the form', () => {
  const marks = () => screen.queryAllByText('AI').length;

  test('EXTRACTED fills the form and marks only what the AI gave', async () => {
    show();
    await saveButton();
    expect(amount().value).toBe('1,250.00');
    expect(note().value).toBe('ร้านทดสอบ');
    expect(screen.getByText('1 Dec 2026')).toBeTruthy();
    const chip = await screen.findByRole('button', { name: 'มื้อหลัก' });
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /สลิป · ร้านทดสอบ/ })).toBeTruthy();
    expect(marks()).toBe(4);
  });

  test('without a shop or category only amount and date are marked', async () => {
    show({ ...slip, aiMerchant: null, aiCategoryId: null });
    await saveButton();
    expect(marks()).toBe(2);
    expect(note().value).toBe('');
    expect(screen.queryByText(/สลิป ·/)).toBeNull();
    await userEvent.click(await saveButton());
    expect(await screen.findByText('กรุณาเลือกหมวด')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });

  test('editing a field removes its AI mark', async () => {
    show();
    await saveButton();
    await userEvent.type(amount(), '5');
    expect(marks()).toBe(3);
    await userEvent.type(note(), ' สาขา 2');
    expect(marks()).toBe(2);
  });

  test('switching to รายรับ clears the category', async () => {
    show();
    await userEvent.click(await screen.findByText('รายรับ'));
    expect(marks()).toBe(3);
    await userEvent.click(await saveButton());
    expect(await screen.findByText('กรุณาเลือกหมวด')).toBeTruthy();
  });

  test('a refetch does not wipe what the user typed', async () => {
    show();
    await saveButton();
    await userEvent.clear(amount());
    await userEvent.type(amount(), '99');
    const before = asked(`/receipts/${id}`);
    // ใบเดียวกันแต่ข้อมูลใหม่ เช่น AI อ่านได้ชื่อร้านต่างจากเดิม
    reply({ ...slip, amount: '500.00', aiMerchant: 'ร้านอื่น' });
    fireEvent(window, new Event('visibilitychange'));
    expect(await screen.findByText('สลิป · ร้านอื่น')).toBeTruthy();
    expect(asked(`/receipts/${id}`)).toBe(before + 1);
    expect(amount().value).toBe('99');
  });

  test('the image opens large and closes', async () => {
    show();
    await userEvent.click(await screen.findByRole('button', { name: /แตะเพื่อขยายดูสลิป/ }));
    const dialog = within(await screen.findByRole('dialog', { name: 'รูปสลิป' }));
    expect(dialog.getByRole('img', { name: 'รูปสลิป' }).getAttribute('src')).toBe(urlOf('one').url);
    await userEvent.click(dialog.getByRole('button', { name: 'ปิด' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(asked(`/receipts/${id}/image-url`)).toBe(1);
  });
});

describe('FAILED', () => {
  const retryButton = () => screen.findByRole('button', { name: 'ลองใหม่' });

  test('is an empty form dated today with retry', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-27T05:00:00Z'), toFake: ['Date'] });
    show(failed);
    await saveButton();
    expect(screen.getByText('AI อ่านสลิปนี้ไม่ได้')).toBeTruthy();
    expect(screen.getByText('อ่านไม่สำเร็จ')).toBeTruthy();
    expect(amount().value).toBe('');
    expect(note().value).toBe('');
    expect(screen.getByText('27 Dec 2026')).toBeTruthy();
    expect(screen.queryByText('AI')).toBeNull();
    expect(await retryButton()).toBeTruthy();
    vi.useRealTimers();
  });

  test('no retry button after three', async () => {
    show({ ...failed, retriesLeft: 0 });
    expect(await screen.findByText('AI อ่านสลิปนี้ไม่ได้')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'ลองใหม่' })).toBeNull();
  });

  test('retry shows reading again, then a fresh form', async () => {
    show(failed);
    await userEvent.type(await screen.findByLabelText('จำนวนเงิน'), '77');
    api.post.mockResolvedValue({
      data: {
        id,
        status: 'PROCESSING',
        amount: null,
        createdAt: slip.createdAt,
        transactionId: null,
      },
    });
    reply(slip);
    await userEvent.click(await retryButton());
    expect(await screen.findByText('กำลังอ่านสลิป...')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith(`/receipts/${id}/retry`);
    await waitFor(() => expect(amount().value).toBe('1,250.00'), { timeout: 4000 });
  });

  test('no free place is a toast and the form stays', async () => {
    const message = 'กำลังอ่านสลิปหลายใบอยู่ กรุณาลองใหม่อีกครั้ง';
    api.post.mockRejectedValue(apiError(503, message));
    show(failed);
    await userEvent.type(await screen.findByLabelText('จำนวนเงิน'), '77');
    await userEvent.click(await retryButton());
    expect(await screen.findByText(message)).toBeTruthy();
    expect(amount().value).toBe('77.00');
    expect(await retryButton()).toBeTruthy();
  });
});

describe('saving', () => {
  const transaction = {
    id: testId(9),
    type: 'EXPENSE',
    amount: '1250.00',
    date: '2026-12-01',
    note: 'ร้านทดสอบ',
    source: 'RECEIPT',
    category: { id: FOOD.id, name: FOOD.name, isProtected: false },
    paymentChannel: null,
    recurringItemId: null,
    receiptId: id,
  };
  const saved = (remaining = 0, nextReceiptId: string | null = null) => ({
    data: { transaction, remaining, nextReceiptId },
  });

  test('sends the form and opens the next slip in place of this one', async () => {
    api.post.mockResolvedValue(saved(2, testId(2)));
    show();
    await userEvent.click(await saveButton());
    expect(await screen.findByText('บันทึกแล้ว เหลืออีก 2 ใบ')).toBeTruthy();
    expect(api.post).toHaveBeenCalledWith(`/receipts/${id}/confirm`, {
      type: 'EXPENSE',
      amount: '1250.00',
      date: '2026-12-01',
      categoryId: FOOD.id,
      paymentChannelId: null,
      note: 'ร้านทดสอบ',
    });
    // replace: กดย้อนกลับแล้วข้ามใบที่บันทึกไปแล้ว
    expect(replace.mock.calls).toEqual([[`/slips/${testId(2)}`]]);
  });

  test('the last one returns to the slips', async () => {
    api.post.mockResolvedValue(saved());
    show();
    await userEvent.click(await saveButton());
    expect(await screen.findByText('บันทึกรายการแล้ว')).toBeTruthy();
    expect(replace.mock.calls).toEqual([['/slips']]);
  });

  test('from the dashboard: the next slip remembers it, the last one goes back to that month', async () => {
    api.post.mockResolvedValueOnce(saved(1, testId(2))).mockResolvedValueOnce(saved());
    reply(slip);
    renderPage(<SlipDetail id={id} dashboardMonth="2026-10" />);
    await userEvent.click(await saveButton());
    await waitFor(() =>
      expect(replace).toHaveBeenLastCalledWith(`/slips/${testId(2)}?from=dashboard&month=2026-10`),
    );
    cleanup();
    renderPage(<SlipDetail id={id} dashboardMonth="2026-10" />);
    await userEvent.click(await saveButton());
    await waitFor(() => expect(replace).toHaveBeenLastCalledWith('/dashboard?month=2026-10'));
  });

  test('opening a saved slip again never shows its old form, not even while loading', async () => {
    api.post.mockResolvedValue(saved());
    function Browser() {
      const [isOpen, setIsOpen] = useState(true);
      return (
        <>
          <button onClick={() => setIsOpen(!isOpen)}>เปลี่ยนหน้า</button>
          {isOpen && <SlipDetail id={id} />}
        </>
      );
    }
    reply(slip);
    renderPage(<Browser />);
    await userEvent.click(await saveButton());
    await waitFor(() => expect(replace).toHaveBeenCalled());
    const switchPage = () => userEvent.click(screen.getByRole('button', { name: 'เปลี่ยนหน้า' }));
    await switchPage();
    replyToGet({});
    await switchPage();
    expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'บันทึกรายการ' })).toBeNull();
  });

  test('a lost answer then saving again goes on normally', async () => {
    api.post
      .mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK'))
      .mockResolvedValueOnce(saved(1, testId(2)));
    show();
    await saveButton();
    // api บันทึกไปแล้ว แต่หน้าเว็บไม่รู้
    reply(confirmed);
    await userEvent.click(await saveButton());
    expect(await screen.findByText('เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่')).toBeTruthy();
    await userEvent.click(await saveButton());
    await waitFor(() => expect(replace).toHaveBeenCalledWith(`/slips/${testId(2)}`));
  });

  test('a slip deleted elsewhere is explained when saving', async () => {
    api.post.mockRejectedValue(apiError(404, 'ไม่พบสลิปนี้'));
    show();
    await saveButton();
    reply(apiError(404, 'ไม่พบสลิปนี้'));
    await userEvent.click(await saveButton());
    expect(await screen.findByText('สลิปอาจถูกลบไปแล้ว')).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  test('a bad category from the api shows under the field', async () => {
    const message = 'ไม่พบหมวดนี้ กรุณาเลือกใหม่';
    api.post.mockRejectedValue(apiError(400, message, 'categoryId'));
    show();
    await userEvent.click(await saveButton());
    expect(await screen.findByText(message)).toBeTruthy();
    expect((await saveButton()).disabled).toBe(false);
  });

  test('leaving while saving does not pull the user back', async () => {
    let finish: (value: unknown) => void = () => undefined;
    api.post.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { unmount } = show();
    await userEvent.click(await saveButton());
    unmount();
    finish(saved(1, testId(2)));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(replace).not.toHaveBeenCalled();
  });
});
