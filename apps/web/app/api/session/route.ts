import type { AuthSession } from '@expense/shared';
import { type NextRequest, NextResponse } from 'next/server';
import { authApi, AuthApiError } from '@/lib/auth/auth-api';
import { decodeSession, encodeSession, SESSION_COOKIE } from '@/lib/auth/session-cookie';

/** ต่ออายุก่อนหมดจริง กันกรณี token หมดระหว่างคำขอกำลังเดินทาง */
const REFRESH_BEFORE_MS = 60_000;

/** หน้าเว็บขอ access token ที่นี่ ต่ออายุให้เมื่อใกล้หมด */
export function GET(request: NextRequest) {
  return respond(request, { forceRefresh: false });
}

/** ต่ออายุทันที ใช้เมื่อ api ตอบ 401 ทั้งที่ token ยังไม่หมดเวลา */
export function POST(request: NextRequest) {
  return respond(request, { forceRefresh: true });
}

async function respond(request: NextRequest, { forceRefresh }: { forceRefresh: boolean }) {
  const session = await decodeSession(request.cookies.get(SESSION_COOKIE.name)?.value);
  if (!session) return endSession();

  const timeLeft = new Date(session.accessTokenExpiresAt).getTime() - Date.now();
  // ไม่เขียน cookie ถ้าไม่ได้ต่ออายุ ไม่งั้นคำตอบที่มาช้าจะเอาใบเก่าทับใบใหม่
  if (!forceRefresh && timeLeft > REFRESH_BEFORE_MS) return accessTokenResponse(session);

  try {
    const renewed = await authApi.refresh(session.refreshToken, request.headers);
    const response = accessTokenResponse(renewed);
    response.cookies.set(SESSION_COOKIE.name, await encodeSession(renewed), {
      ...SESSION_COOKIE.options,
      maxAge: SESSION_COOKIE.maxAge,
    });
    return response;
  } catch (error) {
    if (error instanceof AuthApiError && error.statusCode === 401) return endSession();
    return NextResponse.json(null, { status: 503, headers: NO_STORE });
  }
}

const NO_STORE = { 'cache-control': 'no-store' };

/** ห้ามส่ง refresh token ออกไปกับคำตอบนี้ */
function accessTokenResponse({ accessToken, accessTokenExpiresAt }: AuthSession) {
  return NextResponse.json({ accessToken, accessTokenExpiresAt }, { headers: NO_STORE });
}

function endSession() {
  const response = NextResponse.json(null, { status: 401, headers: NO_STORE });
  response.cookies.set(SESSION_COOKIE.name, '', { ...SESSION_COOKIE.options, maxAge: 0 });
  return response;
}
