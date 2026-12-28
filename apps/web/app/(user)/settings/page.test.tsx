import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, test, vi } from 'vitest';
import { renderPage, replyToGet } from '@/test/api';
import SettingsPage from './page';

const { logoutAction } = vi.hoisted(() => ({ logoutAction: vi.fn() }));
vi.mock('@/lib/auth/actions', () => ({ logoutAction }));

vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient);

beforeEach(() => {
  vi.resetAllMocks();
  replyToGet({});
});

test('logging out works while the LINE card is still loading', async () => {
  const assign = vi.fn();
  vi.stubGlobal('location', { ...window.location, assign });
  logoutAction.mockResolvedValue(undefined);
  renderPage(<SettingsPage />);
  expect(screen.getByRole('heading', { name: 'ตั้งค่า' })).toBeTruthy();
  expect(screen.getByRole('status', { name: 'กำลังโหลด' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'กลับ' }).getAttribute('href')).toBe('/home');
  await userEvent.click(screen.getByRole('button', { name: 'ออกจากระบบ' }));
  expect(logoutAction).toHaveBeenCalledOnce();
  expect(assign).toHaveBeenCalledWith('/login');
  vi.unstubAllGlobals();
});

test('a failed logout says so in Thai and lets you try again', async () => {
  logoutAction.mockRejectedValue(new Error('network'));
  renderPage(<SettingsPage />);
  await userEvent.click(screen.getByRole('button', { name: 'ออกจากระบบ' }));
  expect(await screen.findByText('ออกจากระบบไม่สำเร็จ กรุณาลองใหม่')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'ออกจากระบบ' })).toHaveProperty('disabled', false);
});
