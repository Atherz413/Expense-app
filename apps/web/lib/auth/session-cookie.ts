import { type AuthSession, authSessionSchema } from '@expense/shared';
import { decode, encode } from 'next-auth/jwt';
import { getServerEnv } from '@/lib/env.server';

const isSecure = process.env.NODE_ENV === 'production';

/**
 * cookie ที่เข้ารหัสและเป็น httpOnly มีแค่ server ของ Next ที่ถอดรหัสได้ (spec ข้อ 3)
 * อายุเท่ากับ refresh token
 */
export const SESSION_COOKIE = {
  name: isSecure ? '__Secure-authjs.session-token' : 'authjs.session-token',
  maxAge: 7 * 24 * 60 * 60,
  options: { httpOnly: true, sameSite: 'lax', path: '/', secure: isSecure },
} as const;

/** Auth.js เก็บ claim อะไรก็ได้ใน JWT ของมัน เราเก็บผลจาก api ไว้ใต้ชื่อเดียว */
export type SessionClaims = { authSession: AuthSession };

export const encodeSession = (authSession: AuthSession): Promise<string> =>
  encode({
    token: { authSession } satisfies SessionClaims,
    secret: getServerEnv().AUTH_SECRET,
    salt: SESSION_COOKIE.name,
    maxAge: SESSION_COOKIE.maxAge,
  });

/** คืน null ถ้าไม่มี cookie, หมดอายุ หรือถูกปลอม */
export async function decodeSession(value: string | undefined): Promise<AuthSession | null> {
  if (!value) return null;
  const { AUTH_SECRET: secret } = getServerEnv();
  try {
    const claims = await decode({ token: value, secret, salt: SESSION_COOKIE.name });
    return authSessionSchema.safeParse(claims?.authSession).data ?? null;
  } catch {
    return null;
  }
}
