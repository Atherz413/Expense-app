import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  addDays,
  type Category,
  type CategoryUsage,
  type CreateCategoryInput,
  todayInBangkok,
  type TransactionType,
  type UpdateCategoryInput,
} from '@expense/shared';
import { fieldError } from '../common/field-error';
import { isUniqueViolation } from '../common/unique-violation';
import { type Category as CategoryRow, Prisma } from '../generated/prisma/client';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';
import { categoryNotSelectable, findCategoryOfType } from './category-rules';

const FREQUENT_COUNT = 5;
const FREQUENT_DAYS = 30;

/** "ไม่ระบุหมวด" อยู่ท้ายเสมอ แม้หมวดที่ผู้ใช้สร้างเองมี sortOrder มากกว่า (spec ข้อ 8) */
const ORIGINAL_ORDER = [
  { isProtected: 'asc' },
  { sortOrder: 'asc' },
  { id: 'asc' },
] satisfies Prisma.CategoryOrderByWithRelationInput[];

@Injectable()
export class CategoryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string): Promise<Category[]> {
    const rows = await this.prisma.category.findMany({
      where: { userId, deletedAt: null },
      orderBy: ORIGINAL_ORDER,
    });
    return rows.map(toCategory);
  }

  /** หมวดที่ใช้บ่อยใน 30 วันล่าสุด มีไม่ครบเติมด้วยลำดับเดิม (spec ข้อ 10 F1) */
  async listFrequent(userId: string, type: TransactionType): Promise<Category[]> {
    const since = new Date(addDays(todayInBangkok(), -(FREQUENT_DAYS - 1)));
    const [categories, groups] = await Promise.all([
      this.prisma.category.findMany({
        where: { userId, type, isProtected: false, deletedAt: null },
        orderBy: ORIGINAL_ORDER,
      }),
      this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: { userId, type, deletedAt: null, date: { gte: since } },
        _count: true,
      }),
    ]);
    const counts = new Map(groups.map((group) => [group.categoryId, group._count]));
    const countOf = (category: CategoryRow) => counts.get(category.id) ?? 0;
    // sort คงลำดับเดิมไว้เมื่อจำนวนเท่ากัน
    return categories
      .sort((a, b) => countOf(b) - countOf(a))
      .slice(0, FREQUENT_COUNT)
      .map(toCategory);
  }

  async getUsage(userId: string, id: string): Promise<CategoryUsage> {
    await findOwn(this.prisma, userId, id);
    const where = { categoryId: id, deletedAt: null };
    const [transactionCount, recurringItemCount] = await Promise.all([
      this.prisma.transaction.count({ where }),
      this.prisma.recurringItem.count({ where }),
    ]);
    return { transactionCount, recurringItemCount };
  }

  create(userId: string, { name, type, costType }: CreateCategoryInput): Promise<Category> {
    return this.write(userId, async (tx) => {
      await assertNameFree(tx, { userId, type, name });
      const { _max } = await tx.category.aggregate({
        where: { userId, deletedAt: null },
        _max: { sortOrder: true },
      });
      return toCategory(
        await tx.category.create({
          data: { userId, name, type, costType, sortOrder: (_max.sortOrder ?? 0) + 1 },
        }),
      );
    });
  }

  update(userId: string, id: string, { name, costType }: UpdateCategoryInput): Promise<Category> {
    return this.write(userId, async (tx) => {
      const { type } = await findEditable(tx, userId, id);
      if (type === 'INCOME' && costType) {
        throw fieldError(400, 'costType', 'หมวดรายรับไม่มีกลุ่มค่าใช้จ่าย');
      }
      await assertNameFree(tx, { userId, type, name, exceptId: id });
      return toCategory(
        await tx.category.update({
          where: { id },
          data: { name, costType: costType ?? undefined },
        }),
      );
    });
  }

  /** ย้ายทุกอย่างไปหมวดปลายทางแล้วลบ ใช้รวมหมวดได้ (spec ข้อ 7) */
  delete(userId: string, id: string, moveToId?: string): Promise<void> {
    return this.write(userId, async (tx) => {
      const { type } = await findEditable(tx, userId, id);
      if (moveToId === id) throw categoryNotSelectable('moveToId');
      const destination = moveToId
        ? await findCategoryOfType(tx, { userId, categoryId: moveToId, type, path: 'moveToId' })
        : await tx.category.findFirstOrThrow({
            where: { userId, type, isProtected: true, deletedAt: null },
          });

      const active = { categoryId: id, deletedAt: null };
      await tx.transaction.updateMany({ where: active, data: { categoryId: destination.id } });
      await tx.recurringItem.updateMany({ where: active, data: { categoryId: destination.id } });
      await tx.receipt.updateMany({
        where: { aiCategoryId: id, deletedAt: null, status: { not: 'CONFIRMED' } },
        // "ไม่ระบุหมวด" เลือกในหน้ายืนยันสลิปไม่ได้ จึงปล่อยว่าง
        data: { aiCategoryId: destination.isProtected ? null : destination.id },
      });
      await tx.category.update({ where: { id }, data: { deletedAt: new Date() } });
    });
  }

  private async write<Result>(
    userId: string,
    work: (tx: Prisma.TransactionClient) => Promise<Result>,
  ): Promise<Result> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockUser(tx, userId);
        return work(tx);
      });
    } catch (error) {
      throw isUniqueViolation(error, 'Category') ? nameTaken() : error;
    }
  }
}

async function findOwn(tx: Prisma.TransactionClient, userId: string, id: string) {
  const category = await tx.category.findFirst({ where: { id, userId, deletedAt: null } });
  if (!category) throw new NotFoundException('ไม่พบหมวดนี้');
  return category;
}

async function findEditable(tx: Prisma.TransactionClient, userId: string, id: string) {
  const category = await findOwn(tx, userId, id);
  if (category.isProtected) throw new BadRequestException('หมวดนี้แก้ไขหรือลบไม่ได้');
  return category;
}

type NameCheck = { userId: string; type: TransactionType; name: string; exceptId?: string };

/** เทียบด้วย lower() แบบเดียวกับ index ไม่ใช้ mode: 'insensitive' ซึ่งเป็น ILIKE ที่ % และ _ แทนตัวอื่นได้ */
async function assertNameFree(
  tx: Prisma.TransactionClient,
  { userId, type, name, exceptId }: NameCheck,
) {
  const taken = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Category"
    WHERE "userId" = ${userId}::uuid AND "type" = ${type}::"TransactionType"
      AND lower("name") = lower(${name}) AND "deletedAt" IS NULL`;
  if (taken.some(({ id }) => id !== exceptId)) throw nameTaken();
}

const nameTaken = () => fieldError(409, 'name', 'มีหมวดชื่อนี้แล้ว');

const toCategory = ({ id, name, type, costType, isProtected }: CategoryRow): Category => ({
  id,
  name,
  type,
  costType,
  isProtected,
});
