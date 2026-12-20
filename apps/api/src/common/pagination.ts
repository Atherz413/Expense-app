import type { Paginated } from '@expense/shared';

type PageQuery = { page: number; limit: number };

export const toSkipTake = ({ page, limit }: PageQuery) => ({
  skip: (page - 1) * limit,
  take: limit,
});

/** รูปแบบ response เดียวของทุก endpoint ที่แบ่งหน้า (spec ข้อ 11) */
export const toPage = <Item>(data: Item[], total: number, limit: number): Paginated<Item> => ({
  data,
  total,
  totalPages: Math.ceil(total / limit),
});
