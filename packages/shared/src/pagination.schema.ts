import { z } from 'zod';

const MAX_PAGE = 100_000;

const pageNumberSchema = (message: string, max: number) =>
  z.coerce.number(message).int(message).min(1, message).max(max, message);

/** query string เป็น string เสมอ (spec ข้อ 11 Pagination) */
export const paginationQuerySchema = z.object({
  page: pageNumberSchema('เลขหน้าไม่ถูกต้อง', MAX_PAGE).default(1).meta({ example: 1 }),
  limit: pageNumberSchema('จำนวนต่อหน้าต้องเป็น 1–100', 100).default(20).meta({ example: 20 }),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const paginatedSchema = <Item extends z.ZodType>(item: Item) =>
  z.object({
    data: z.array(item),
    /** จำนวนทั้งหมดที่ตรงเงื่อนไข ไม่ใช่แค่หน้านี้ */
    total: z.int().min(0).meta({ example: 25 }),
    totalPages: z.int().min(0).meta({ example: 2 }),
  });
export type Paginated<Item> = { data: Item[]; total: number; totalPages: number };
