import { type NextRequest, NextResponse } from 'next/server';
import { getRedirect } from '@/lib/auth/route-access';
import { decodeSession, SESSION_COOKIE } from '@/lib/auth/session-cookie';

/**
 * พาไปหน้าที่ถูกตาม role อ่าน cookie อย่างเดียว ไม่เขียน
 * ตัวกันข้อมูลจริงคือ api ซึ่งตรวจ token และสถานะบัญชีทุก request
 */
export async function proxy(request: NextRequest) {
  const session = await decodeSession(request.cookies.get(SESSION_COOKIE.name)?.value);
  const target = getRedirect(request.nextUrl.pathname, session?.user.role ?? null);
  return target ? NextResponse.redirect(new URL(target, request.url)) : NextResponse.next();
}

export const config = {
  // ไม่รวม route ของ Next เอง, /api และไฟล์ใน public (มีจุดในชื่อ)
  matcher: ['/((?!api/|_next/|.*\\..*).*)'],
};
