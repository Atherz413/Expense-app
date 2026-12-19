'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { statusOf } from '@/lib/api/errors';

const MAX_RETRIES = 2;

/** api ตอบ 4xx แล้วลองใหม่ก็ได้ผลเดิม */
function shouldRetry(failureCount: number, error: Error): boolean {
  const status = statusOf(error);
  const isRefused = status !== undefined && status >= 400 && status < 500;
  return !isRefused && failureCount < MAX_RETRIES;
}

/** เน็ตหลุดต้อง error ทันที ค่าเริ่มต้นจะหยุดรอจนเน็ตกลับมาโดยไม่บอกผู้ใช้ */
const networkMode = 'always';

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: shouldRetry, networkMode },
          mutations: { networkMode },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
