'use server';

import {
  type ApiError,
  type LoginInput,
  loginSchema,
  type SignUpInput,
  signUpSchema,
} from '@expense/shared';
import { cookies, headers } from 'next/headers';
import { signIn, SignInRefused, signOut } from './auth';
import { authApi } from './auth-api';
import { homePathOf } from './route-access';
import { decodeSession, SESSION_COOKIE } from './session-cookie';

export type AuthActionResult =
  { ok: true; redirectTo: string } | { ok: false; message: string; details?: ApiError['details'] };

const UNAVAILABLE = 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่';

export async function loginAction(input: LoginInput): Promise<AuthActionResult> {
  const { data } = loginSchema.safeParse(input);
  return data ? signInWith('login', data) : { ok: false, message: 'ข้อมูลไม่ถูกต้อง' };
}

export async function signUpAction(input: SignUpInput): Promise<AuthActionResult> {
  const { data } = signUpSchema.safeParse(input);
  return data ? signInWith('sign-up', data) : { ok: false, message: 'ข้อมูลไม่ถูกต้อง' };
}

async function signInWith(
  provider: 'login' | 'sign-up',
  credentials: LoginInput | SignUpInput,
): Promise<AuthActionResult> {
  try {
    await signIn(provider, { ...credentials, redirect: false });
  } catch (error) {
    if (!(error instanceof SignInRefused)) return { ok: false, message: UNAVAILABLE };
    const { message, details } = error.reason;
    return { ok: false, message, details };
  }
  const session = await readSession();
  return session
    ? { ok: true, redirectTo: homePathOf(session.user.role) }
    : { ok: false, message: UNAVAILABLE };
}

/** ล้าง cookie เสมอแม้ติดต่อ api ไม่ได้ ไม่งั้นผู้ใช้จะออกจากเครื่องนี้ไม่ได้ */
export async function logoutAction(): Promise<void> {
  const session = await readSession();
  try {
    if (session) await authApi.logout(session.refreshToken, await headers());
  } catch {
    console.error('Logout: could not revoke the refresh token');
  }
  await signOut({ redirect: false });
}

const readSession = async () => decodeSession((await cookies()).get(SESSION_COOKIE.name)?.value);
