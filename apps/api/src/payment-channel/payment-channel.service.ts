import { Injectable, NotFoundException } from '@nestjs/common';
import type { PaymentChannel, PaymentChannelInput } from '@expense/shared';
import { fieldError } from '../common/field-error';
import { isUniqueViolation } from '../common/unique-violation';
import type { Prisma } from '../generated/prisma/client';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';

const CHANNEL_FIELDS = { id: true, name: true } satisfies Prisma.PaymentChannelSelect;

@Injectable()
export class PaymentChannelService {
  constructor(private readonly prisma: PrismaService) {}

  /** ตามลำดับที่สร้าง */
  list(userId: string): Promise<PaymentChannel[]> {
    return this.prisma.paymentChannel.findMany({
      where: { userId, deletedAt: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: CHANNEL_FIELDS,
    });
  }

  create(userId: string, { name }: PaymentChannelInput): Promise<PaymentChannel> {
    return this.write(userId, async (tx) => {
      await assertNameFree(tx, { userId, name });
      return tx.paymentChannel.create({ data: { userId, name }, select: CHANNEL_FIELDS });
    });
  }

  update(userId: string, id: string, { name }: PaymentChannelInput): Promise<PaymentChannel> {
    return this.write(userId, async (tx) => {
      await assertExists(tx, userId, id);
      await assertNameFree(tx, { userId, name, exceptId: id });
      return tx.paymentChannel.update({ where: { id }, data: { name }, select: CHANNEL_FIELDS });
    });
  }

  /** รายการเดิมเปลี่ยนเป็นไม่ระบุช่องทาง (spec ข้อ 7) */
  delete(userId: string, id: string): Promise<void> {
    return this.write(userId, async (tx) => {
      await assertExists(tx, userId, id);
      const active = { paymentChannelId: id, deletedAt: null };
      await tx.transaction.updateMany({ where: active, data: { paymentChannelId: null } });
      await tx.recurringItem.updateMany({ where: active, data: { paymentChannelId: null } });
      await tx.paymentChannel.update({ where: { id }, data: { deletedAt: new Date() } });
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
      throw isUniqueViolation(error, 'PaymentChannel') ? nameTaken() : error;
    }
  }
}

async function assertExists(tx: Prisma.TransactionClient, userId: string, id: string) {
  const count = await tx.paymentChannel.count({ where: { id, userId, deletedAt: null } });
  if (count === 0) throw new NotFoundException('ไม่พบช่องทางนี้');
}

type NameCheck = { userId: string; name: string; exceptId?: string };

/** เทียบด้วย lower() แบบเดียวกับ index (เหตุผลเดียวกับชื่อหมวด) */
async function assertNameFree(tx: Prisma.TransactionClient, { userId, name, exceptId }: NameCheck) {
  const taken = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "PaymentChannel"
    WHERE "userId" = ${userId}::uuid AND lower("name") = lower(${name}) AND "deletedAt" IS NULL`;
  if (taken.some(({ id }) => id !== exceptId)) throw nameTaken();
}

const nameTaken = () => fieldError(409, 'name', 'มีช่องทางชื่อนี้แล้ว');
