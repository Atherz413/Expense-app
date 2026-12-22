import {
  calendarDateSchema,
  currentMonthInBangkok,
  daysBetween,
  idSchema,
  MAX_FILTER_CATEGORIES,
  MAX_RANGE_DAYS,
  monthRange,
  NO_CHANNEL,
  paginationQuerySchema,
  type TransactionFilterParams,
  type TransactionType,
  transactionTypeSchema,
} from '@expense/shared';

export const HISTORY_PATH = '/history';

/** ตัวกรองของหน้าประวัติ เก็บใน URL ทั้งหมด (spec ข้อ 10 F3) */
export type HistoryFilters = {
  from: string;
  to: string;
  type: TransactionType | null;
  categoryIds: string[];
  /** id ช่องทาง / "none" = ไม่ระบุช่องทาง / null = ทุกช่องทาง */
  channelId: string | null;
  q: string;
};

type SearchParams = Record<string, string | string[] | undefined>;

/** ค่าตั้งต้น = เดือนปัจจุบันตามเวลาไทย ไม่มีตัวกรองอื่น ("ล้างตัวกรอง" กลับมาที่นี่) */
export const defaultFilters = (): HistoryFilters => ({
  ...monthRange(currentMonthInBangkok()),
  type: null,
  categoryIds: [],
  channelId: null,
  q: '',
});

const single = (value: string | string[] | undefined) =>
  typeof value === 'string' ? value : undefined;

/**
 * URL แก้มือได้ ค่าที่ใช้ไม่ได้ถือว่าไม่ได้ใส่ หน้าจึงไม่พังและ api ไม่ตอบ 400
 * ช่วงวันที่ใช้ไม่ได้ (กลับหัว / เกิน 366 วัน) → เดือนปัจจุบัน
 */
export function readFilters(params: SearchParams): HistoryFilters {
  const defaults = defaultFilters();
  const from = calendarDateSchema.safeParse(single(params.from)).data;
  const to = calendarDateSchema.safeParse(single(params.to)).data;
  const range = from && to ? { from, to } : { from: defaults.from, to: defaults.to };
  const usable = range.from <= range.to && daysBetween(range.from, range.to) < MAX_RANGE_DAYS;
  const categoryIds = (single(params.categoryIds) ?? '')
    .split(',')
    .flatMap((id) => idSchema('').safeParse(id).data ?? []);
  const channel = single(params.channelId);
  return {
    ...(usable ? range : { from: defaults.from, to: defaults.to }),
    type: transactionTypeSchema.safeParse(single(params.type)).data ?? null,
    categoryIds: [...new Set(categoryIds)].slice(0, MAX_FILTER_CATEGORIES),
    channelId: channel === NO_CHANNEL ? NO_CHANNEL : (idSchema('').safeParse(channel).data ?? null),
    q: (single(params.q) ?? '').trim().slice(0, 100),
  };
}

/** เลขหน้าใน URL แก้มือได้ ค่าที่ใช้ไม่ได้ถือเป็นหน้า 1 */
export const readPage = (value: string | string[] | undefined): number =>
  paginationQuerySchema.shape.page.safeParse(value).data ?? 1;

/** ค่าที่ส่งให้ api (ไม่มีเลขหน้า) / หน้าเว็บส่งช่วงวันที่ทุกครั้ง */
export function toApiParams(filters: HistoryFilters): TransactionFilterParams {
  return {
    from: filters.from,
    to: filters.to,
    ...(filters.type && { type: filters.type }),
    ...(filters.categoryIds.length > 0 && { categoryIds: filters.categoryIds.join(',') }),
    ...(filters.channelId && { channelId: filters.channelId }),
    ...(filters.q && { q: filters.q }),
  };
}

/** กรองอย่างอื่นนอกจากช่วงวันที่ → ใช้ข้อความ "ไม่พบรายการที่ตรงกับตัวกรอง" (design-system 5.4 #3) */
export const hasNarrowingFilter = (filters: HistoryFilters) =>
  Boolean(filters.type || filters.categoryIds.length || filters.channelId || filters.q);

/** ต่างจากค่าตั้งต้น → มีปุ่ม "ล้างตัวกรอง" */
export function isDefaultFilter(filters: HistoryFilters) {
  const defaults = defaultFilters();
  return (
    !hasNarrowingFilter(filters) && filters.from === defaults.from && filters.to === defaults.to
  );
}

/**
 * URL ของหน้าประวัติ ใส่เฉพาะค่าที่ไม่ใช่ค่าตั้งต้น
 * ช่วงวันที่ใส่เสมอเมื่อมีตัวกรอง ลิงก์ที่แชร์จึงได้ช่วงเดิมแม้เปิดเดือนอื่น
 * เช่น historyHref({ ...filters, categoryIds: [id] }, 2) → /history?from=…&to=…&categoryIds=…&page=2
 */
export function historyHref(filters: Partial<HistoryFilters> = {}, page = 1): string {
  const full = { ...defaultFilters(), ...filters };
  const params = new URLSearchParams();
  if (!isDefaultFilter(full)) {
    for (const [key, value] of Object.entries(toApiParams(full))) params.set(key, String(value));
  }
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return query ? `${HISTORY_PATH}?${query}` : HISTORY_PATH;
}

export const transactionHref = (id: string) => `${HISTORY_PATH}/${id}`;

/** ลิงก์ "ดูทั้งหมด" / แตะหมวดใน Dashboard: กรองทั้งเดือนที่เลือก (spec ข้อ 10 Dashboard) */
export const monthHistoryHref = (month: string, filters: Partial<HistoryFilters> = {}) =>
  historyHref({ ...monthRange(month), ...filters });
