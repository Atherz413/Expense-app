import { RECURRING_PATH } from './nav-items';

export const NEW_RECURRING_PATH = `${RECURRING_PATH}/new`;

export const recurringItemHref = (id: string) => `${RECURRING_PATH}/${id}`;

export const recurringEditHref = (id: string) => `${recurringItemHref(id)}/edit`;

export const recurringListHref = (page: number) =>
  page > 1 ? `${RECURRING_PATH}?page=${page}` : RECURRING_PATH;
