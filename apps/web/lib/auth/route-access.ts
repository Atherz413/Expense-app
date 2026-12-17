import type { Role } from '@expense/shared';

const GUEST_PATHS = ['/', '/login', '/register'];

export const LOGIN_PATH = '/login';

export const homePathOf = (role: Role) => (role === 'ADMIN' ? '/admin' : '/home');

const isAdminPath = (path: string) => path === '/admin' || path.startsWith('/admin/');

/** spec ข้อ 4: คืน path ที่ต้องพาไปแทน หรือ null ถ้าเข้าหน้านี้ได้ */
export function getRedirect(path: string, role: Role | null): string | null {
  const isGuestPath = GUEST_PATHS.includes(path);
  if (!role) return isGuestPath ? null : LOGIN_PATH;
  const isAllowed = !isGuestPath && isAdminPath(path) === (role === 'ADMIN');
  return isAllowed ? null : homePathOf(role);
}
