import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateTransactionInput,
  ListTransactionsQuery,
  Paginated,
  Transaction,
  TransactionInput,
} from '@expense/shared';
import { assertCategoryUsable } from '../category/category-rules';
import { fieldError } from '../common/field-error';
import { toPage, toSkipTake } from '../common/pagination';
import { isUniqueViolation } from '../common/unique-violation';
import { Prisma } from '../generated/prisma/client';
import { assertChannelUsable } from '../payment-channel/payment-channel-rules';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';

const WITH_NAMES = {
  category: { select: { id: true, name: true, isProtected: true } },
  paymentChannel: { select: { id: true, name: true } },
} satisfies Prisma.TransactionInclude;

type TransactionRow = Prisma.TransactionGetPayload<{ include: typeof WITH_NAMES }>;

@Injectable()
export class TransactionService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: ListTransactionsQuery): Promise<Paginated<Transaction>> {
    const where = {
      userId,
      deletedAt: null,
      date: { gte: toDbDate(query.from), lte: toDbDate(query.to) },
    } satisfies Prisma.TransactionWhereInput;
    const [rows, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include: WITH_NAMES,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        ...toSkipTake(query),
      }),
      this.prisma.transaction.count({ where }),
    ]);
    return toPage(rows.map(toTransaction), total, query.limit);
  }

  async get(userId: string, id: string): Promise<Transaction> {
    return toTransaction(await findOwn(this.prisma, userId, id));
  }

  /**
   * id มาจากหน้าเว็บ ส่งซ้ำได้รายการเดิมโดยไม่แก้ทับ / ไม่ส่งมา DB สร้างให้ (spec ข้อ 11 "กดบันทึกซ้ำ")
   * ผู้ใช้คนเดียวกันส่งพร้อมกันรอกันที่ lockUser / คนละคนชน PK แทน
   */
  create(userId: string, input: CreateTransactionInput): Promise<Transaction> {
    return this.write(userId, async (tx) => {
      const saved =
        input.id &&
        (await tx.transaction.findUnique({ where: { id: input.id }, include: WITH_NAMES }));
      if (saved) {
        if (saved.userId !== userId || saved.deletedAt) throw notFound();
        return toTransaction(saved);
      }
      await assertCategoryUsable(tx, { userId, ...input });
      await assertChannelUsable(tx, { userId, ...input });
      const data = { ...toData(input), id: input.id, userId, source: 'MANUAL' as const };
      try {
        return toTransaction(await tx.transaction.create({ data, include: WITH_NAMES }));
      } catch (error) {
        if (isUniqueViolation(error, 'Transaction')) throw notFound();
        throw error;
      }
    });
  }

  /** source และการผูกกับสลิปหรือรอบรายการประจำไม่เปลี่ยน (SRS FR-32) */
  update(userId: string, id: string, input: TransactionInput): Promise<Transaction> {
    return this.write(userId, async (tx) => {
      const current = await findOwn(tx, userId, id);
      if (current.source === 'RECURRING' && input.type !== current.type) {
        throw fieldError(400, 'type', 'รายการจากรายการประจำเปลี่ยนประเภทไม่ได้');
      }
      await assertCategoryUsable(tx, { userId, ...input, currentCategoryId: current.categoryId });
      await assertChannelUsable(tx, { userId, ...input });
      const data = toData(input);
      return toTransaction(
        await tx.transaction.update({ where: { id }, data, include: WITH_NAMES }),
      );
    });
  }

  /** ลบสลิปที่ผูกอยู่ด้วย ส่วนรอบของรายการประจำเป็น SKIPPED และเก็บ transactionId ไว้ (spec ข้อ 7) */
  delete(userId: string, id: string): Promise<void> {
    return this.write(userId, async (tx) => {
      await findOwn(tx, userId, id);
      const deletedAt = new Date();
      const linked = { transactionId: id, deletedAt: null };
      await tx.receipt.updateMany({ where: linked, data: { deletedAt } });
      await tx.recurringOccurrence.updateMany({ where: linked, data: { status: 'SKIPPED' } });
      await tx.transaction.update({ where: { id }, data: { deletedAt } });
    });
  }

  private write<Result>(
    userId: string,
    work: (tx: Prisma.TransactionClient) => Promise<Result>,
  ): Promise<Result> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      return work(tx);
    });
  }
}

async function findOwn(tx: Prisma.TransactionClient, userId: string, id: string) {
  const row = await tx.transaction.findFirst({
    where: { id, userId, deletedAt: null },
    include: WITH_NAMES,
  });
  if (!row) throw notFound();
  return row;
}

const notFound = () => new NotFoundException('ไม่พบรายการนี้');

/** คอลัมน์ date ไม่มีเวลา Prisma แทนด้วยเที่ยงคืน UTC ของวันนั้น */
function toDbDate(date: string): Date;
function toDbDate(date: string | undefined): Date | undefined;
function toDbDate(date: string | undefined) {
  return date === undefined ? undefined : new Date(date);
}

const toData = ({ type, amount, date, categoryId, paymentChannelId, note }: TransactionInput) => ({
  type,
  amount,
  date: toDbDate(date),
  categoryId,
  paymentChannelId,
  note,
});

const toTransaction = (row: TransactionRow): Transaction => ({
  id: row.id,
  type: row.type,
  amount: row.amount.toFixed(2),
  date: row.date.toISOString().slice(0, 10),
  note: row.note,
  source: row.source,
  category: row.category,
  paymentChannel: row.paymentChannel,
});
