// @vitest-environment node
import type { AuthSession } from '@expense/shared';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { decodeSession, encodeSession, SESSION_COOKIE } from '@/lib/auth/session-cookie';
import { GET, POST } from './route';

const MINUTE = 60_000;
const sessionExpiringIn = (milliseconds: number, name = 'old'): AuthSession => ({
  user: {
    id: '01a28218-ea27-7495-bb22-209ebb7d86fe',
    name: 'มิน',
    email: 'min@mail.com',
    role: 'USER',
  },
  accessToken: `access-${name}`,
  accessTokenExpiresAt: new Date(Date.now() + milliseconds).toISOString(),
  refreshToken: `refresh-${name}`,
});

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv('AUTH_SECRET', 'a'.repeat(32));
  vi.stubEnv('INTERNAL_API_SECRET', 'i'.repeat(32));
  vi.stubEnv('API_URL', 'http://api.test');
  vi.stubEnv('TRUST_PROXY_HOPS', '1');
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

async function requestWith(session?: AuthSession) {
  const headers = new Headers({ 'x-forwarded-for': '203.0.113.7' });
  if (session) headers.set('cookie', `${SESSION_COOKIE.name}=${await encodeSession(session)}`);
  return new NextRequest('http://localhost:3000/api/session', { headers });
}

test('returns the access token but never the refresh token', async () => {
  const response = await GET(await requestWith(sessionExpiringIn(10 * MINUTE)));
  const text = await response.text();
  expect(JSON.parse(text)).toMatchObject({ accessToken: 'access-old' });
  expect(text).not.toContain('refresh');
  expect(response.headers.get('cache-control')).toBe('no-store');
});

// ถ้าเขียน cookie กลับทุกครั้ง คำตอบที่มาช้าจะทับใบใหม่ด้วยใบเก่า แล้วโดนมองว่าใช้ token ซ้ำ
test('does not touch the cookie while the token is still good', async () => {
  const response = await GET(await requestWith(sessionExpiringIn(10 * MINUTE)));
  expect(fetchMock).not.toHaveBeenCalled();
  expect(response.cookies.get(SESSION_COOKIE.name)).toBeUndefined();
});

test('refreshes an expiring token and stores the new one in an httpOnly cookie', async () => {
  fetchMock.mockResolvedValue(Response.json(sessionExpiringIn(15 * MINUTE, 'new')));
  const response = await GET(await requestWith(sessionExpiringIn(MINUTE / 2)));
  expect(await response.json()).toMatchObject({ accessToken: 'access-new' });

  const [url, init] = fetchMock.mock.calls[0] ?? [];
  expect(url).toBe('http://api.test/auth/refresh');
  expect(init?.body).toBe(JSON.stringify({ refreshToken: 'refresh-old' }));
  expect(init?.headers).toMatchObject({
    'x-internal-secret': 'i'.repeat(32),
    'x-client-ip': '203.0.113.7',
  });

  const cookie = response.cookies.get(SESSION_COOKIE.name);
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 });
  expect(cookie?.value).not.toContain('refresh-new');
  expect((await decodeSession(cookie?.value))?.refreshToken).toBe('refresh-new');
});

test('POST refreshes even when the token still looks good', async () => {
  fetchMock.mockResolvedValue(Response.json(sessionExpiringIn(15 * MINUTE, 'new')));
  const response = await POST(await requestWith(sessionExpiringIn(10 * MINUTE)));
  expect(await response.json()).toMatchObject({ accessToken: 'access-new' });
});

test('a refused refresh ends the session', async () => {
  fetchMock.mockResolvedValue(Response.json({ message: 'x' }, { status: 401 }));
  const response = await GET(await requestWith(sessionExpiringIn(0)));
  expect(response.status).toBe(401);
  expect(response.cookies.get(SESSION_COOKIE.name)).toMatchObject({ value: '', maxAge: 0 });
});

test('an api that is down does not log the user out', async () => {
  fetchMock.mockRejectedValue(new TypeError('fetch failed'));
  const response = await GET(await requestWith(sessionExpiringIn(0)));
  expect(response.status).toBe(503);
  expect(response.cookies.get(SESSION_COOKIE.name)).toBeUndefined();
});

test('no session or a forged cookie is a 401', async () => {
  expect((await GET(await requestWith())).status).toBe(401);
  const forged = new NextRequest('http://localhost:3000/api/session', {
    headers: { cookie: `${SESSION_COOKIE.name}=forged` },
  });
  expect((await GET(forged)).status).toBe(401);
});
