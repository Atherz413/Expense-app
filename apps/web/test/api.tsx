import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { AppToaster } from '@/components/ui/toast';

/** ใช้แทน apiClient: vi.mock('@/lib/api/client', async () => (await import('@/test/api')).mockClient) */
export const api = {
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
};
export const mockClient = { apiClient: api };

type Reply = unknown;

/** ตอบ GET ตาม path ตัวที่ไม่ได้กำหนดจะค้างอยู่ในสถานะโหลด */
export function replyToGet(replies: Record<string, Reply>) {
  api.get.mockImplementation((path: string) => {
    if (!(path in replies)) return new Promise(() => undefined);
    const reply = replies[path];
    return reply instanceof Error ? Promise.reject(reply) : Promise.resolve({ data: reply });
  });
}

export function apiError(status: number, message: string, field?: string) {
  return new AxiosError('failed', undefined, undefined, undefined, {
    status,
    data: {
      statusCode: status,
      error: 'Error',
      message,
      ...(field && { details: [{ path: field, message }] }),
      timestamp: '2026-12-17T00:00:00.000Z',
      path: '/',
    },
  } as AxiosResponse);
}

export function renderPage(page: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      {page}
      <AppToaster />
    </QueryClientProvider>,
  );
}

export const testId = (number: number) =>
  `0193d7a0-0000-7000-8000-${String(number).padStart(12, '0')}`;
