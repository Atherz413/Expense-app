import '@/app/globals.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { expect, test, vi } from 'vitest';
import SettingsPage from '@/app/(user)/settings/page';
import { HomeScreen } from '@/components/home/home-screen';

vi.mock('@/lib/api/client', () => ({
  apiClient: { get: vi.fn(() => new Promise(() => undefined)) },
}));
vi.mock('@/lib/auth/actions', () => ({ logoutAction: vi.fn() }));

const show = (page: ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>);
const bodyColor = () => getComputedStyle(document.body).backgroundColor;

// iOS ใช้สีของ body ตรงแถบสถานะและตอนลากเกินขอบหน้า
test('the body is dark on Home only', () => {
  const home = show(<HomeScreen />);
  expect(bodyColor()).toBe('rgb(10, 17, 40)');
  home.unmount();
  show(<SettingsPage />);
  expect(bodyColor()).toBe('rgb(254, 252, 251)');
});

test('the browser may not darken the colours by itself', () => {
  const scheme = getComputedStyle(document.documentElement).colorScheme.split(' ');
  expect(scheme).toContain('only');
  expect(scheme).toContain('light');
});
