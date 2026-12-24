import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateCategoryInput,
  DefaultCategory,
  TransactionType,
  UpdateCategoryInput,
} from '@expense/shared';
import { UNCATEGORIZED_NAME } from '../category/uncategorized';
import { fieldError } from '../common/field-error';
import { isUniqueViolation } from '../common/unique-violation';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type Transaction = Prisma.TransactionClient;
type Row = Pick<DefaultCategory, 'id' | 'name' | 'type' | 'costType'>;

/**
 * ชุดหมวดตั้งต้นที่คัดลอกให้ผู้ใช้ตอนสมัคร (spec ข้อ 8, 10 Admin)
 * แก้หรือลบที่นี่ไม่กระทบหมวดของผู้ใช้เดิม เพราะการสมัครคัดลอกค่าไป ไม่ได้อ้าง FK
 */
@Injectable()
export class DefaultCategoryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<DefaultCategory[]> {
    const rows = await this.prisma.defaultCategory.findMany({
      where: { deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toDefaultCategory);
  }

  create({ name, type, costType }: CreateCategoryInput): Promise<DefaultCategory> {
    return this.write(async (tx) => {
      await assertNameFree(tx, { type, name });
      // นับแถวที่ลบแล้วด้วย (spec ข้อ 8 v2.46) ตัวใหม่จึงอยู่ท้ายเสมอ
      const { _max } = await tx.defaultCategory.aggregate({ _max: { sortOrder: true } });
      const sortOrder = (_max.sortOrder ?? 0) + 1;
      return toDefaultCategory(
        await tx.defaultCategory.create({ data: { name, type, costType, sortOrder } }),
      );
    });
  }

  /** แก้ประเภทไม่ได้ / costType null = ไม่เปลี่ยน / รายรับส่ง costType มา → 400 */
  update(id: string, { name, costType }: UpdateCategoryInput): Promise<DefaultCategory> {
    return this.write(async (tx) => {
      const { type } = await findActive(tx, id);
      // เหมือนหมวดของ USER (spec ข้อ 8)
      if (type === 'INCOME' && costType) {
        throw fieldError(400, 'costType', 'หมวดรายรับไม่มีกลุ่มค่าใช้จ่าย');
      }
      await assertNameFree(tx, { type, name, exceptId: id });
      const nextCostType = costType ?? undefined;
      return toDefaultCategory(
        await tx.defaultCategory.update({ where: { id }, data: { name, costType: nextCostType } }),
      );
    });
  }

  async remove(id: string): Promise<void> {
    await this.write(async (tx) => {
      await findActive(tx, id);
      await tx.defaultCategory.update({ where: { id }, data: { deletedAt: new Date() } });
    });
  }

  private async write<Result>(work: (tx: Transaction) => Promise<Result>): Promise<Result> {
    try {
      return await this.prisma.$transaction(work);
    } catch (error) {
      // ชื่อเดียวกันพร้อมกัน ผ่านการเช็คทั้งคู่ แต่ partial unique index ยอมให้เขียนได้แถวเดียว
      throw isUniqueViolation(error, 'DefaultCategory') ? nameTaken() : error;
    }
  }
}

async function findActive(tx: Transaction, id: string) {
  const row = await tx.defaultCategory.findFirst({ where: { id, deletedAt: null } });
  if (!row) throw new NotFoundException('ไม่พบหมวดตั้งต้นนี้');
  return row;
}

type NameCheck = { type: TransactionType; name: string; exceptId?: string };

/** เทียบด้วย lower() แบบเดียวกับ index ไม่ใช้ ILIKE ที่ % และ _ แทนตัวอื่นได้ */
async function assertNameFree(tx: Transaction, { type, name, exceptId }: NameCheck) {
  // ผู้ใช้ทุกคนได้ "ไม่ระบุหมวด" จากโค้ดตอนสมัคร (spec ข้อ 8) ถ้าอยู่ในชุดนี้ด้วย การสมัครทุกครั้งจะชน unique index
  if (name.toLowerCase() === UNCATEGORIZED_NAME.toLowerCase()) {
    throw fieldError(409, 'name', 'ชื่อนี้เป็นหมวดระบบที่ผู้ใช้ทุกคนมีอยู่แล้ว');
  }
  const taken = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "DefaultCategory"
    WHERE "type" = ${type}::"TransactionType"
      AND lower("name") = lower(${name}) AND "deletedAt" IS NULL`;
  if (taken.some(({ id }) => id !== exceptId)) throw nameTaken();
}

const nameTaken = () => fieldError(409, 'name', 'มีหมวดตั้งต้นชื่อนี้แล้ว');

const toDefaultCategory = ({ id, name, type, costType }: Row): DefaultCategory => ({
  id,
  name,
  type,
  costType,
});
