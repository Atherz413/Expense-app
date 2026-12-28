import '@/app/globals.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import SettingsPage from '@/app/(user)/settings/page';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api/client', () => ({ apiClient: { get } }));
vi.mock('@/lib/auth/actions', () => ({ logoutAction: vi.fn() }));

beforeEach(() => {
  get.mockResolvedValue({
    data: {
      isAvailable: true,
      isLinked: false,
      addFriendUrl: 'https://line.me/R/ti/p/%40000test',
      code: { value: '888888', expiresAt: new Date(Date.now() + 600_000).toISOString() },
    },
  });
});

test('Settings with a code fits 360 px and logout sits at the bottom', async () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SettingsPage />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(document.body.textContent).toContain('888888'));
  expect(window.innerWidth).toBe(360);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  const logout = [...document.querySelectorAll('button')].find(
    (button) => button.textContent === 'ออกจากระบบ',
  );
  expect(logout?.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight - 16, 0);
});
