import { paginationQuerySchema } from '@expense/shared';

export const HISTORY_PATH = '/history';

export const historyHref = (page: number) =>
  page === 1 ? HISTORY_PATH : `${HISTORY_PATH}?page=${page}`;

export const transactionHref = (id: string) => `${HISTORY_PATH}/${id}`;

/** เลขหน้าใน URL แก้มือได้ ค่าที่ใช้ไม่ได้ถือเป็นหน้า 1 */
export const readPage = (value: string | string[] | undefined): number =>
  paginationQuerySchema.shape.page.safeParse(value).data ?? 1;
