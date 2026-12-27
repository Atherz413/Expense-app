import type { Receipt } from '@expense/shared';
import { RECEIPT_MAX_BYTES } from '@expense/shared';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { toast } from 'sonner';
import { api, apiError, renderPage, replyToGet, testId } from '@/test/api';
import { tick } from '@/test/lagging-router';
import { SlipList } from './slip-list';

const { push, replace } = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, replace }) }));
vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const slip = (number: number, override: Partial<Receipt> = {}): Receipt => ({
  id: testId(number),
  status: 'UPLOADED',
  amount: null,
  createdAt: '2026-12-10T17:30:00.000Z', // 11 Dec เวลาไทย
  transactionId: null,
  ...override,
});
const pageOf = (data: Receipt[], total = data.length, totalPages = 1) => ({
  data,
  total,
  totalPages,
});
const image = (name = 'slip.jpg', bytes = 10) =>
  new File([new Uint8Array(bytes)], name, { type: 'image/jpeg' });

beforeEach(() => {
  cleanup();
  // sonner จำ toast ข้าม test
  toast.dismiss();
  vi.resetAllMocks();
});

const show = (reply: unknown = pageOf([slip(1)]), page = 1) => {
  replyToGet({ '/receipts': reply });
  return renderPage(<SlipList page={page} />);
};
const scanButton = () => screen.findByRole('button', { name: 'สแกนสลิป' });
async function choose(file: File) {
  await scanButton();
  await userEvent.upload(screen.getByLabelText('เลือกรูปสลิป'), file);
}
/** สิ่งที่ส่งใน POST /receipts ครั้งที่ index */
function sent(index: number) {
  const [path, body, config] = api.post.mock.calls[index] as [string, FormData, object];
  return { path, id: body.get('id'), file: body.get('file') as File, config };
}

describe('the list', () => {
  test('loading keeps the scan button and shows no empty or error text', async () => {
    replyToGet({});
    renderPage(<SlipList page={1} />);
    expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
    expect(await scanButton()).toBeTruthy();
    expect(screen.queryByText('ยังไม่มีสลิป')).toBeNull();
  });

  test('empty explains what scanning does, with one scan button', async () => {
    show(pageOf([], 0, 0));
    expect(await screen.findByText('ยังไม่มีสลิป')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'สแกนสลิป' })).toHaveLength(1);
  });

  test('error can be retried and scanning still works', async () => {
    show(new Error('network'));
    expect(await screen.findByText('ไม่สามารถดึงรายการสลิปได้ กรุณาลองใหม่อีกครั้ง')).toBeTruthy();
    expect(await scanButton()).toBeTruthy();
    replyToGet({ '/receipts': pageOf([slip(1)]) });
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
    expect(await screen.findByText('11 Dec 2026')).toBeTruthy();
  });

  test.each([
    ['UPLOADED', null, '—11 Dec 2026กำลังอ่าน...'],
    ['PROCESSING', null, '—11 Dec 2026กำลังอ่าน...'],
    ['EXTRACTED', '65.00', '฿65.0011 Dec 2026รอยืนยัน'],
    ['FAILED', null, '—11 Dec 2026อ่านไม่สำเร็จ'],
  ] as const)('a %s row opens the slip', async (status, amount, text) => {
    show(pageOf([slip(1, { status, amount })]));
    const row = await screen.findByRole('link', { name: /11 Dec 2026/ });
    expect(row.textContent).toBe(text);
    expect(row.getAttribute('href')).toBe(`/slips/${testId(1)}`);
  });

  test('a CONFIRMED row opens its transaction', async () => {
    show(pageOf([slip(1, { status: 'CONFIRMED', amount: '80.00', transactionId: testId(9) })]));
    const row = await screen.findByRole('link', { name: /ยืนยันแล้ว/ });
    expect(row.getAttribute('href')).toBe(`/history/${testId(9)}`);
  });

  test('pages link to each other', async () => {
    show(pageOf([slip(1)], 21, 2));
    const next = await screen.findByRole('link', { name: /ถัดไป ›/ });
    expect(next.getAttribute('href')).toBe('/slips?page=2');
  });

  test('a page past the end goes back to the last page', async () => {
    show(pageOf([], 20, 1), 2);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/slips'));
  });
});

describe('while a slip is being read', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test('polls every 2 s until no slip is being read, then stops', async () => {
    show(pageOf([slip(1), slip(2, { status: 'EXTRACTED', amount: '65.00' })]));
    await tick(50);
    expect(api.get).toHaveBeenCalledTimes(1);
    await tick(2050);
    expect(api.get).toHaveBeenCalledTimes(2);

    replyToGet({ '/receipts': pageOf([slip(1, { status: 'EXTRACTED', amount: '80.00' })]) });
    await tick(2050);
    expect(screen.getByText('฿80.00')).toBeTruthy();
    await tick(10_000);
    expect(api.get).toHaveBeenCalledTimes(3);
  });

  test.each([
    ['a lost connection', new AxiosError('Network Error', 'ERR_NETWORK')],
    ['429', apiError(429, 'ส่งคำขอถี่เกินไป')],
  ])('%s keeps the list, shows no toast and polling goes on', async (_name, error) => {
    show(pageOf([slip(1)]));
    await tick(50);
    replyToGet({ '/receipts': error });
    await tick(6100);
    expect(api.get).toHaveBeenCalledTimes(4);
    expect(screen.getByText('กำลังอ่าน...')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    replyToGet({ '/receipts': pageOf([slip(1, { status: 'FAILED' })]) });
    await tick(2050);
    expect(screen.getByText('อ่านไม่สำเร็จ')).toBeTruthy();
  });
});

describe('uploading', () => {
  test('sends the image with a new id, then opens the slip', async () => {
    api.post.mockResolvedValue({ data: slip(2) });
    show(pageOf([slip(1)], 21, 2), 2);
    await choose(image());
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(sent(0)).toMatchObject({ path: '/receipts', config: { timeout: 60_000 } });
    expect(sent(0).id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    expect(sent(0).file.name).toBe('slip.jpg');
    expect(push).toHaveBeenCalledWith(`/slips/${sent(0).id as string}`);
  });

  test('leaving during the upload does not pull the user back', async () => {
    let finish: (value: unknown) => void = () => undefined;
    api.post.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { unmount } = show();
    await choose(image());
    unmount();
    finish({ data: slip(2) });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(push).not.toHaveBeenCalled();
  });

  test('cannot be started twice', async () => {
    api.post.mockReturnValue(new Promise(() => undefined));
    show();
    await choose(image());
    const button = await screen.findByRole<HTMLButtonElement>('button', { name: 'กำลังอัปโหลด...' });
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('เลือกรูปสลิป'), { target: { files: [image()] } });
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  test('a file over 5 MB is refused without sending it', async () => {
    show();
    await choose(image('big.jpg', RECEIPT_MAX_BYTES + 1));
    expect(await screen.findByText('ไฟล์ใหญ่เกิน 5 MB')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });

  test('accepts only the image types the api takes, so iPhones convert HEIC', async () => {
    show();
    await scanButton();
    const input = screen.getByLabelText('เลือกรูปสลิป');
    expect(input.getAttribute('accept')).toBe('image/jpeg,image/png,image/webp');
    expect(input.hasAttribute('capture')).toBe(false);
  });

  test.each([
    [400, 'เปิดรูปนี้ไม่ได้ กรุณาเลือกรูปใหม่'],
    [413, 'ไฟล์ใหญ่เกิน 5 MB'],
    [429, 'อัปโหลดสลิปครบ 50 ใบของวันนี้แล้ว'],
    [503, 'ที่เก็บรูปใช้งานไม่ได้ชั่วคราว กรุณาลองใหม่ภายหลัง'],
  ])('%i is a toast, not a dialog', async (status, message) => {
    api.post.mockRejectedValue(apiError(status, message));
    show();
    await choose(image());
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await scanButton()).toBeTruthy();
  });
});

describe('when it is unclear whether the upload worked', () => {
  const UNCLEAR = [
    ['500', apiError(500, 'เกิดข้อผิดพลาด')],
    ['a dropped connection', new AxiosError('Network Error', 'ERR_NETWORK')],
    ['a timeout', new AxiosError('timeout of 60000ms exceeded', 'ECONNABORTED')],
  ] as const;
  const dialog = () => screen.findByRole('dialog', { name: 'อัปโหลดไม่สำเร็จ' });
  const press = async (name: string) =>
    userEvent.click(within(await dialog()).getByRole('button', { name }));

  test.each(UNCLEAR)('%s: retrying sends the same image with the same id', async (_name, error) => {
    api.post.mockRejectedValueOnce(error).mockResolvedValueOnce({ data: slip(2) });
    show();
    const file = image();
    await choose(file);
    expect((await dialog()).textContent).toContain('เช็คอินเทอร์เน็ตแล้วลองใหม่ รูปเดิมจะไม่ถูกบันทึกซ้ำ');
    await press('ลองใหม่');
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(sent(1).id).toBe(sent(0).id);
    expect(sent(1).file).toBe(sent(0).file);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('while retrying it cannot be pressed again or closed', async () => {
    api.post
      .mockRejectedValueOnce(apiError(500, 'x'))
      .mockReturnValueOnce(new Promise(() => undefined));
    show();
    await choose(image());
    await press('ลองใหม่');
    const box = within(await dialog());
    const retry = await box.findByRole<HTMLButtonElement>('button', { name: 'กำลังอัปโหลด...' });
    expect(retry.disabled).toBe(true);
    expect(box.getByRole<HTMLButtonElement>('button', { name: 'ยกเลิก' }).disabled).toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(await dialog()).toBeTruthy();
    expect(api.post).toHaveBeenCalledTimes(2);
  });

  test('failing the same way again keeps the dialog open', async () => {
    api.post.mockRejectedValue(apiError(500, 'x'));
    show();
    await choose(image());
    await press('ลองใหม่');
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
    expect(await within(await dialog()).findByRole('button', { name: 'ลองใหม่' })).toBeTruthy();
  });

  const BUSY = 'กำลังอัปโหลดสลิปอีกใบอยู่ รอสักครู่แล้วลองใหม่';

  test('a retry while the first request still works keeps the image and id until it is done', async () => {
    api.post
      .mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK'))
      .mockRejectedValueOnce(apiError(409, BUSY))
      .mockResolvedValueOnce({ data: slip(2) });
    show();
    await choose(image());
    await press('ลองใหม่');
    expect(await within(await dialog()).findByText(BUSY)).toBeTruthy();
    expect((await dialog()).textContent).not.toContain('เช็คอินเทอร์เน็ต');
    await press('ลองใหม่');
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.post).toHaveBeenCalledTimes(3);
    expect([sent(1).id, sent(2).id]).toEqual([sent(0).id, sent(0).id]);
    expect(sent(2).file).toBe(sent(0).file);
  });

  test('409 on the first try opens the dialog, and losing the connection next changes the text', async () => {
    api.post
      .mockRejectedValueOnce(apiError(409, BUSY))
      .mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK'));
    show();
    await choose(image());
    expect((await dialog()).textContent).toContain(BUSY);
    await press('ลองใหม่');
    expect(await within(await dialog()).findByText(/เช็คอินเทอร์เน็ต/)).toBeTruthy();
    expect(screen.queryByText(BUSY)).toBeNull();
    expect(sent(1).id).toBe(sent(0).id);
  });

  test('a clear answer on the retry closes the dialog and becomes a toast', async () => {
    api.post
      .mockRejectedValueOnce(apiError(500, 'x'))
      .mockRejectedValueOnce(apiError(429, 'อัปโหลดสลิปครบ 50 ใบของวันนี้แล้ว'));
    show();
    await choose(image());
    await press('ลองใหม่');
    expect(await screen.findByText('อัปโหลดสลิปครบ 50 ใบของวันนี้แล้ว')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('after cancelling, the next image gets a new id', async () => {
    api.post.mockRejectedValueOnce(apiError(500, 'x')).mockResolvedValueOnce({ data: slip(2) });
    show();
    await choose(image());
    await press('ยกเลิก');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await choose(image());
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(sent(1).id).not.toBe(sent(0).id);
  });
});
