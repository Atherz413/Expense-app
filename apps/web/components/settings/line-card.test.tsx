import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, apiError, renderPage, replyToGet } from '@/test/api';
import { LineCard } from './line-card';

vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

const ADD_FRIEND_URL = 'https://line.me/R/ti/p/%40000test';
const NOT_LINKED = {
  isAvailable: true,
  isLinked: false,
  addFriendUrl: ADD_FRIEND_URL,
  code: null,
};
const LINKED = { ...NOT_LINKED, isLinked: true };
const NOT_CONFIGURED = { ...NOT_LINKED, isAvailable: false, addFriendUrl: null };
const withCode = (minutes: number, value = '482915') => ({
  ...NOT_LINKED,
  code: { value, expiresAt: new Date(Date.now() + minutes * 60_000).toISOString() },
});
const reply = (link: unknown) => replyToGet({ '/line/link': link });
const button = (name: string) => screen.findByRole<HTMLButtonElement>('button', { name });
/** ถามสถานะรอบถัดไป */
const nextPoll = () => act(() => vi.advanceTimersByTimeAsync(3000));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
  // toast อยู่นอก React จึงค้างไปถึง test ถัดไป
  toast.dismiss();
});

describe('before linking', () => {
  test('shows a skeleton while loading', () => {
    reply(new Promise(() => undefined));
    renderPage(<LineCard />);
    expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
  });

  test('a failed load says so and can be retried', async () => {
    reply(apiError(500, 'error'));
    renderPage(<LineCard />);
    expect(await screen.findByText('ไม่สามารถดึงสถานะ LINE ได้ กรุณาลองใหม่อีกครั้ง')).toBeTruthy();
    reply(NOT_LINKED);
    await userEvent.click(await button('ลองใหม่'));
    expect(await screen.findByText('ยังไม่ผูก')).toBeTruthy();
  });

  test('offers to add the account and to ask for a code, without the code step yet', async () => {
    reply(NOT_LINKED);
    renderPage(<LineCard />);
    expect(await screen.findByText('ยังไม่ผูก')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'เพิ่มเพื่อน LINE' }).getAttribute('href')).toBe(
      ADD_FRIEND_URL,
    );
    expect(await button('ขอรหัสผูก LINE')).toBeTruthy();
    expect(screen.queryByText('พิมพ์รหัสนี้ในแชท LINE')).toBeNull();
    expect(screen.queryByText('รหัสหมดอายุแล้ว กรุณาขอรหัสใหม่')).toBeNull();
    await nextPoll();
    expect(api.get).toHaveBeenCalledOnce();
  });

  test('without the LINE settings on the server there are no steps', async () => {
    reply(NOT_CONFIGURED);
    renderPage(<LineCard />);
    expect(await screen.findByText('ยังไม่เปิดให้ใช้')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('the code', () => {
  test('asking blocks a second press, then shows the code and what to do with it', async () => {
    let finish: (value: unknown) => void = () => undefined;
    api.post.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    reply(NOT_LINKED);
    renderPage(<LineCard />);
    await userEvent.click(await button('ขอรหัสผูก LINE'));
    expect((await button('กำลังขอรหัส...')).disabled).toBe(true);
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/line/link-code');
    const link = withCode(10);
    reply(link);
    finish({ data: link });
    expect(await screen.findByText('482915')).toBeTruthy();
    expect(screen.getByText('หมดอายุใน 10 นาที')).toBeTruthy();
    expect(screen.getByText('พิมพ์รหัสนี้ในแชท LINE')).toBeTruthy();
  });

  test('opening the page again shows the same code with the minutes that are left', async () => {
    reply(withCode(6.5));
    renderPage(<LineCard />);
    expect(await screen.findByText('482915')).toBeTruthy();
    expect(screen.getByText('หมดอายุใน 7 นาที')).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(60_000));
    expect(screen.getByText('หมดอายุใน 6 นาที')).toBeTruthy();
  });

  test('an expired code is replaced by a message and the page stops asking', async () => {
    reply(withCode(1));
    renderPage(<LineCard />);
    await screen.findByText('482915');
    reply(NOT_LINKED);
    await nextPoll();
    expect(await screen.findByText('รหัสหมดอายุแล้ว กรุณาขอรหัสใหม่')).toBeTruthy();
    expect(screen.queryByText('482915')).toBeNull();
    expect(screen.queryByText('พิมพ์รหัสนี้ในแชท LINE')).toBeNull();
    const calls = api.get.mock.calls.length;
    await nextPoll();
    expect(api.get).toHaveBeenCalledTimes(calls);
  });

  test('a refused request shows the message of the api and can be sent again', async () => {
    api.post.mockRejectedValue(apiError(503, 'ยังไม่เปิดให้ใช้ LINE'));
    reply(NOT_LINKED);
    renderPage(<LineCard />);
    await userEvent.click(await button('ขอรหัสผูก LINE'));
    expect((await screen.findByRole('alert')).textContent).toContain('ยังไม่เปิดให้ใช้ LINE');
    expect((await button('ขอรหัสผูก LINE')).disabled).toBe(false);
  });

  test('already linked from another device: the card shows it', async () => {
    api.post.mockRejectedValue(apiError(409, 'ผูก LINE อยู่แล้ว'));
    reply(NOT_LINKED);
    renderPage(<LineCard />);
    const ask = await button('ขอรหัสผูก LINE');
    reply(LINKED);
    await userEvent.click(ask);
    expect(await screen.findByText('ผูกแล้ว')).toBeTruthy();
  });
});

describe('linked', () => {
  test('typing the code in LINE changes the card and says so once', async () => {
    reply(withCode(10));
    renderPage(<LineCard />);
    await screen.findByText('482915');
    reply(LINKED);
    await nextPoll();
    expect(await screen.findByText('ผูกแล้ว')).toBeTruthy();
    expect(await screen.findAllByText('ผูก LINE แล้ว')).toHaveLength(1);
    expect(screen.queryByText('482915')).toBeNull();
  });

  test('opening the page when already linked shows no toast', async () => {
    reply(LINKED);
    renderPage(<LineCard />);
    expect(await button('ยกเลิกการผูก')).toBeTruthy();
    expect(screen.queryByText('ผูก LINE แล้ว')).toBeNull();
    expect(screen.queryByText('ขอรหัสผูก LINE')).toBeNull();
  });

  test('unlinking blocks a second press, then goes back to the steps', async () => {
    let finish: (value: unknown) => void = () => undefined;
    api.delete.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    reply(LINKED);
    renderPage(<LineCard />);
    await userEvent.click(await button('ยกเลิกการผูก'));
    expect((await button('กำลังยกเลิก...')).disabled).toBe(true);
    expect(api.delete).toHaveBeenCalledExactlyOnceWith('/line/link');
    finish({ data: '' });
    expect(await screen.findByText('ยกเลิกการผูก LINE แล้ว')).toBeTruthy();
    expect(screen.getByText('ยังไม่ผูก')).toBeTruthy();
    expect(screen.queryByText('รหัสหมดอายุแล้ว กรุณาขอรหัสใหม่')).toBeNull();
  });

  test('a failed unlink keeps the link and shows a toast', async () => {
    api.delete.mockRejectedValue(new Error('network'));
    reply(LINKED);
    renderPage(<LineCard />);
    await userEvent.click(await button('ยกเลิกการผูก'));
    expect((await screen.findByRole('alert')).textContent).toContain('เชื่อมต่อไม่สำเร็จ');
    await waitFor(() => expect(screen.getByText('ผูกแล้ว')).toBeTruthy());
  });

  test('can still unlink when LINE was turned off on the server', async () => {
    reply({ ...NOT_CONFIGURED, isLinked: true });
    renderPage(<LineCard />);
    expect(await screen.findByText('ผูกแล้ว')).toBeTruthy();
    expect(await button('ยกเลิกการผูก')).toBeTruthy();
  });
});
