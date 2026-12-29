// @vitest-environment node
import type { AuthSession, Role } from '@expense/shared';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { loginAction, logoutAction, signUpAction } from './actions';
import { decodeSession, encodeSession, SESSION_COOKIE } from './session-cookie';

type StoredCookie = { value: string; options?: { httpOnly?: boolean; maxAge?: number } };
const jar = vi.hoisted(() => new Map<string, StoredCookie>());
// แทนเฉพาะ cookie และ header ของคำขอ ส่วน Auth.js และการเข้ารหัส cookie ใช้ของจริง
vi.mock('next/headers', () => ({
  // เบราว์เซอร์ส่ง cookie มากับ header ด้วย และ Auth.js ล้างเฉพาะ cookie ที่เห็นในนั้น
  headers: () => {
    const cookie = [...jar].map(([name, { value }]) => `${name}=${value}`).join('; ');
    return Promise.resolve(new Headers({ 'x-forwarded-for': '203.0.113.7', cookie }));
  },
  cookies: () =>
    Promise.resolve({
      get: (name: string) => jar.get(name),
      set: (name: string, value: string, options?: StoredCookie['options']) => {
        if (value === '' || options?.maxAge === 0) jar.delete(name);
        else jar.set(name, { value, options });
      },
    }),
}));

const sessionOf = (role: Role): AuthSession => ({
  user: {
    id: '01a28218-ea27-7495-bb22-209ebb7d86fe',
    name: 'มิน',
    email: 'min@example.com',
    role,
  },
  accessToken: 'access',
  accessTokenExpiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  refreshToken: 'refresh',
});
const apiError = (statusCode: number, message: string, details?: object[]) =>
  Response.json(
    {
      statusCode,
      error: 'Error',
      message,
      details,
      timestamp: '2026-12-21T05:30:00.000Z',
      path: '/auth',
    },
    { status: statusCode },
  );

const api = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv('AUTH_SECRET', 'a'.repeat(32));
  vi.stubEnv('INTERNAL_API_SECRET', 'i'.repeat(32));
  vi.stubEnv('API_URL', 'http://api.test');
  vi.stubEnv('TRUST_PROXY_HOPS', '1');
  vi.stubGlobal('fetch', api);
  jar.clear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  api.mockReset();
});

const credentials = { email: 'min@example.com', password: 'Secret1' };
const newAccount = { name: 'มิน', ...credentials };
const sentTo = (call: number) => {
  const [url, init] = api.mock.calls[call]!;
  return { url, body: JSON.parse(init!.body as string) as unknown };
};

describe('login (FR-02)', () => {
  test.each<[Role, string]>([
    ['USER', '/home'],
    ['ADMIN', '/admin'],
  ])('%s goes to %s with an encrypted httpOnly cookie', async (role, redirectTo) => {
    const session = sessionOf(role);
    api.mockResolvedValueOnce(Response.json(session));

    expect(await loginAction(credentials)).toEqual({ ok: true, redirectTo });
    expect(sentTo(0)).toEqual({ url: 'http://api.test/auth/login', body: credentials });
    const cookie = jar.get(SESSION_COOKIE.name)!;
    expect(cookie.options?.httpOnly).toBe(true);
    expect(cookie.value).not.toContain('refresh');
    expect(await decodeSession(cookie.value)).toEqual(session);
  });

  test('a refused login gives the reason of the api and no cookie', async () => {
    api.mockResolvedValueOnce(apiError(401, 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'));
    expect(await loginAction(credentials)).toMatchObject({
      ok: false,
      message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
    });
    expect(jar.size).toBe(0);
  });

  test('an api that cannot be reached is not reported as a wrong password', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    api.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect(await loginAction(credentials)).toEqual({
      ok: false,
      message: 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่',
    });
    expect(jar.size).toBe(0);
  });
});

describe('sign-up (FR-01)', () => {
  test('logs in right away and goes home', async () => {
    api.mockResolvedValueOnce(Response.json(sessionOf('USER'), { status: 201 }));
    expect(await signUpAction(newAccount)).toEqual({ ok: true, redirectTo: '/home' });
    expect(sentTo(0)).toEqual({ url: 'http://api.test/auth/sign-up', body: newAccount });
    expect(jar.has(SESSION_COOKIE.name)).toBe(true);
  });

  test('a used email comes back with the field it belongs to', async () => {
    const details = [{ path: 'email', message: 'อีเมลนี้ถูกใช้แล้ว' }];
    api.mockResolvedValueOnce(apiError(409, 'อีเมลนี้ถูกใช้แล้ว', details));
    expect(await signUpAction(newAccount)).toMatchObject({ ok: false, details });
    expect(jar.size).toBe(0);
  });
});

describe('logout (FR-04)', () => {
  beforeEach(async () => {
    jar.set(SESSION_COOKIE.name, { value: await encodeSession(sessionOf('USER')) });
  });

  test('ends the session at the api and clears the cookie', async () => {
    api.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await logoutAction();
    expect(sentTo(0)).toEqual({
      url: 'http://api.test/auth/logout',
      body: { refreshToken: 'refresh' },
    });
    expect(jar.has(SESSION_COOKIE.name)).toBe(false);
  });

  test('clears the cookie even when the api is down, without logging the token', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    api.mockRejectedValueOnce(new TypeError('fetch failed'));
    await logoutAction();
    expect(jar.has(SESSION_COOKIE.name)).toBe(false);
    expect(log.mock.calls).toEqual([['Logout: could not revoke the refresh token']]);
  });
});
