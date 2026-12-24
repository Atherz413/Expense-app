import type { UserStatus } from '@expense/shared';

export const ADMIN_PATH = '/admin';
export const ADMIN_USERS_PATH = '/admin/users';
export const ADMIN_DEFAULT_CATEGORIES_PATH = '/admin/default-categories';

export type UserListFilter = { q?: string; status?: UserStatus; page: number };

/** ตัวกรองรายชื่อผู้ใช้อยู่ใน URL (spec ข้อ 10 Admin v2.46) ค่าตั้งต้นไม่ใส่ */
export function adminUsersHref({ q, status, page }: UserListFilter): string {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (status) params.set('status', status);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `${ADMIN_USERS_PATH}?${query}` : ADMIN_USERS_PATH;
}

/** ค่าผิดรูปแบบใน URL ถือว่าไม่ได้กรอง */
export const readUserStatus = (value: unknown): UserStatus | undefined =>
  value === 'ACTIVE' || value === 'SUSPENDED' ? value : undefined;

export const readSearch = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, 100) : undefined;
