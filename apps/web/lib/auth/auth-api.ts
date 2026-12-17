import {
  type ApiError,
  apiErrorSchema,
  type AuthSession,
  authSessionSchema,
  CLIENT_IP_HEADER,
  INTERNAL_SECRET_HEADER,
  type LoginInput,
  type SignUpInput,
} from '@expense/shared';
import { getServerEnv } from '@/lib/env.server';
import { getForwardedClientIp } from './client-ip';

const TIMEOUT_MS = 10_000;

/** api ตอบว่าไม่ผ่าน (ต่างจากติดต่อ api ไม่ได้ ซึ่งเป็น error ของ fetch) */
export class AuthApiError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
    readonly details?: ApiError['details'],
  ) {
    super(message);
  }
}

/** เรียกจาก server ของ Next เท่านั้น requestHeaders คือ header ที่เบราว์เซอร์ส่งมา */
export const authApi = {
  signUp: (input: SignUpInput, requestHeaders: Headers) =>
    postForSession('/auth/sign-up', input, requestHeaders),
  login: (input: LoginInput, requestHeaders: Headers) =>
    postForSession('/auth/login', input, requestHeaders),
  refresh: (refreshToken: string, requestHeaders: Headers) =>
    postForSession('/auth/refresh', { refreshToken }, requestHeaders),
  logout: async (refreshToken: string, requestHeaders: Headers) => {
    await post('/auth/logout', { refreshToken }, requestHeaders);
  },
};

async function postForSession(
  path: string,
  body: object,
  requestHeaders: Headers,
): Promise<AuthSession> {
  const response = await post(path, body, requestHeaders);
  return authSessionSchema.parse(await response.json());
}

async function post(path: string, body: object, requestHeaders: Headers): Promise<Response> {
  const env = getServerEnv();
  const clientIp = getForwardedClientIp(requestHeaders, env.TRUST_PROXY_HOPS);
  const response = await fetch(`${env.API_URL}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      [INTERNAL_SECRET_HEADER]: env.INTERNAL_API_SECRET,
      ...(clientIp && { [CLIENT_IP_HEADER]: clientIp }),
    },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.ok) return response;

  const error = apiErrorSchema.safeParse(await response.json().catch(() => null));
  throw new AuthApiError(
    response.status,
    error.data?.message ?? 'เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่',
    error.data?.details,
  );
}
