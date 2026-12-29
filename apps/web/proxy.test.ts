// @vitest-environment node
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Role } from '@expense/shared';
import { beforeAll, expect, test, vi } from 'vitest';
import manifest from '@/app/manifest';
import { getRedirect } from '@/lib/auth/route-access';

let goesThroughProxy: (url: string) => boolean;
beforeAll(async () => {
  // Next ตั้งตัวแปรนี้เองตอนรันจริง นอก Next ต้องตั้งก่อน import
  vi.stubGlobal('AsyncLocalStorage', AsyncLocalStorage);
  const { unstable_doesMiddlewareMatch: matches } =
    await import('next/experimental/testing/server');
  const { config } = await import('./proxy');
  goesThroughProxy = (url) => matches({ config, nextConfig: {}, url });
});

test.each([
  '/manifest.webmanifest',
  '/icon.png',
  '/apple-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/mascot/happy.png',
  '/mascot/worried.png',
  '/mascot/shocked.png',
  '/mascot/dazed.png',
  '/mascot/error.png',
])('%s opens without login', (url) => {
  expect(goesThroughProxy(url)).toBe(false);
});

test.each<[Role | null, string | null]>([
  [null, '/login'],
  ['USER', null],
  ['ADMIN', '/admin'],
])('opening the app as %s goes to %s', (role, target) => {
  const url = manifest().start_url!;
  expect(goesThroughProxy(url)).toBe(true);
  expect(getRedirect(url, role)).toBe(target);
});
