import type { Role } from '@expense/shared';
import { toReturnPath } from './next-path';

const GUEST_PATHS = ['/', '/login', '/register'];

export const LOGIN_PATH = '/login';

export const homePathOf = (role: Role) => (role === 'ADMIN' ? '/admin' : '/home');

/** ไปหน้า login โดยจำหน้าที่เปิดอยู่ ถ้าเป็นหน้าที่กลับไปได้ */
export function loginPathFrom(path: string): string {
  const next = toReturnPath(path);
  return next ? `${LOGIN_PATH}?next=${next}` : LOGIN_PATH;
}

/** กลับหน้าเดิมเฉพาะ USER / ADMIN เปิดหน้านั้นไม่ได้ (spec ข้อ 4) */
export const pathAfterLogin = (redirectTo: string, next: string | null) =>
  redirectTo === homePathOf('USER') ? (next ?? redirectTo) : redirectTo;

const isAdminPath = (path: string) => path === '/admin' || path.startsWith('/admin/');

/** spec ข้อ 4: คืน path ที่ต้องพาไปแทน หรือ null ถ้าเข้าหน้านี้ได้ */
export function getRedirect(path: string, role: Role | null): string | null {
  const isGuestPath = GUEST_PATHS.includes(path);
  if (!role) return isGuestPath ? null : loginPathFrom(path);
  const isAllowed = !isGuestPath && isAdminPath(path) === (role === 'ADMIN');
  return isAllowed ? null : homePathOf(role);
}
