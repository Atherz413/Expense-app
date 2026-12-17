import { type AuthSession, loginSchema, signUpSchema } from '@expense/shared';
import NextAuth, { CredentialsSignin } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { getServerEnv } from '@/lib/env.server';
import { authApi, AuthApiError } from './auth-api';
import { SESSION_COOKIE, type SessionClaims } from './session-cookie';

/** พาเหตุผลจาก api ออกมาถึง server action เพราะ Auth.js ส่งต่อเฉพาะ error ชนิดนี้ */
export class SignInRefused extends CredentialsSignin {
  constructor(readonly reason: AuthApiError) {
    super();
  }
}

/**
 * Auth.js สร้างและล้าง cookie ของ session ส่วนการออกและตรวจ token เป็นของ api ฝ่ายเดียว
 *
 * ไม่เปิด route ของ Auth.js (/api/auth/*) เพราะมันเขียน cookie กลับทุกครั้งที่อ่าน session
 * คำตอบที่มาช้าจะเอา refresh token ใบเก่าทับใบใหม่ แล้วผู้ใช้จะถูก logout ทุกเครื่อง
 * การต่ออายุ token จึงทำที่ app/api/session/route.ts ที่เดียว
 */
export const { signIn, signOut } = NextAuth(() => ({
  secret: getServerEnv().AUTH_SECRET,
  trustHost: true,
  session: { strategy: 'jwt', maxAge: SESSION_COOKIE.maxAge },
  cookies: { sessionToken: { name: SESSION_COOKIE.name, options: SESSION_COOKIE.options } },
  pages: { signIn: '/login' },
  logger: {
    error: (error) => {
      // รหัสผ่านผิดเป็นเรื่องปกติ ไม่ใช่ความผิดพลาดของระบบ
      if (!(error instanceof CredentialsSignin)) console.error(`Auth.js: ${error.name}`);
    },
  },
  providers: [
    credentialsProvider('login', (input, headers) =>
      authApi.login(loginSchema.parse(input), headers),
    ),
    credentialsProvider('sign-up', (input, headers) =>
      authApi.signUp(signUpSchema.parse(input), headers),
    ),
  ],
  callbacks: {
    jwt: ({ token, user }) =>
      isSignedInUser(user) ? ({ authSession: user.authSession } satisfies SessionClaims) : token,
  },
}));

type SignedInUser = { id: string; authSession: AuthSession };

const isSignedInUser = (user: unknown): user is SignedInUser =>
  typeof user === 'object' && user !== null && 'authSession' in user;

function credentialsProvider(
  id: string,
  authenticate: (input: unknown, headers: Headers) => Promise<AuthSession>,
) {
  return Credentials({
    id,
    credentials: { name: {}, email: {}, password: {} },
    authorize: async (input, request): Promise<SignedInUser> => {
      try {
        const authSession = await authenticate(input, request.headers);
        return { id: authSession.user.id, authSession };
      } catch (error) {
        throw error instanceof AuthApiError ? new SignInRefused(error) : error;
      }
    },
  });
}
