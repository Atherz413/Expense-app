import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { type PayOccurrenceInput, todayInBangkok, type Transaction } from '@expense/shared';
import { toDbDate } from '../common/db-date';
import type { Prisma } from '../generated/prisma/client';
import { assertChannelUsable } from '../payment-channel/payment-channel-rules';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';
import { deleteTransaction } from '../transaction/delete-transaction';
import { toTransaction, TRANSACTION_INCLUDE } from '../transaction/transaction-response';
import { markNotified } from './line-notified';
import { openRoundAfter, recurringTransaction, settleRounds } from './rounds';

const ROUND_INCLUDE = {
  recurringItem: true,
  transaction: { include: TRANSACTION_INCLUDE },
} satisfies Prisma.RecurringOccurrenceInclude;

type Round = Prisma.RecurringOccurrenceGetPayload<{ include: typeof ROUND_INCLUDE }>;

@Injectable()
export class RecurringOccurrenceService {
  constructor(private readonly prisma: PrismaService) {}

  /** กันจ่ายซ้ำด้วยสถานะของรอบ: จ่ายไปแล้วตอบรายการเดิม ไม่แก้ทับ (spec ข้อ 11 "กดบันทึกซ้ำ") */
  pay(userId: string, id: string, input: PayOccurrenceInput): Promise<Transaction> {
    return this.change(userId, id, async (tx, round) => {
      if (round.status === 'PAID' && round.transaction) return toTransaction(round.transaction);
      // คำขอเก่าที่มาช้าต้องไม่สร้างรายการที่ผู้ใช้ลบไปแล้วกลับมา
      if (round.status === 'SKIPPED') throw new ConflictException('รอบนี้ถูกข้ามไปแล้ว');
      assertUserCanClose(round);
      const { paymentChannelId } = input;
      await assertChannelUsable(tx, { userId, paymentChannelId });
      const { id: transactionId } = await tx.transaction.create({
        data: {
          ...recurringTransaction(round.recurringItem),
          amount: input.amount,
          date: toDbDate(input.date),
          paymentChannelId,
        },
      });
      await closeRound(tx, round, { status: 'PAID', transactionId });
      // PAID ที่ไม่มีแถวนี้ = ระบบลงบัญชีให้ รอบที่จ่ายเองจึงต้องจดไว้ เผื่อเปลี่ยนโหมดเป็น AUTO ทีหลัง
      await markNotified(tx, [{ occurrenceId: round.id, type: 'AUTO_PAID' }]);
      return toTransaction(
        await tx.transaction.findUniqueOrThrow({
          where: { id: transactionId },
          include: TRANSACTION_INCLUDE,
        }),
      );
    });
  }

  skip(userId: string, id: string): Promise<void> {
    return this.change(userId, id, async (tx, round) => {
      if (round.status === 'SKIPPED') return;
      if (round.status === 'PAID') throw new ConflictException('รอบนี้จ่ายไปแล้ว');
      assertUserCanClose(round);
      await closeRound(tx, round, { status: 'SKIPPED' });
    });
  }

  /** ระบบลงบัญชีให้แต่เงินไม่ได้ถูกตัดจริง: ลบรายการที่ลงไว้ รอบเป็น SKIPPED (spec ข้อ 6.2) */
  notCharged(userId: string, id: string): Promise<void> {
    return this.change(userId, id, async (tx, round) => {
      if (round.recurringItem.mode !== 'AUTO') {
        throw new ConflictException('ใช้ได้เฉพาะรายการที่ตัดอัตโนมัติ');
      }
      if (round.status === 'SKIPPED') return;
      if (round.status !== 'PAID' || !round.transactionId) {
        throw new ConflictException('รอบนี้ยังไม่ได้ลงบัญชี');
      }
      await deleteTransaction(tx, round.transactionId);
    });
  }

  /** อ่านรอบหลัง lock เสมอ สถานะที่ใช้ตัดสินจึงเป็นค่าล่าสุดแม้ cron หรืออีกคำขอมาพร้อมกัน */
  private change<Result>(
    userId: string,
    id: string,
    work: (tx: Prisma.TransactionClient, round: Round) => Promise<Result>,
  ): Promise<Result> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const round = await tx.recurringOccurrence.findFirst({
        where: { id, deletedAt: null, recurringItem: { userId, deletedAt: null } },
        include: ROUND_INCLUDE,
      });
      if (!round) throw new NotFoundException('ไม่พบรอบนี้');
      return work(tx, round);
    });
  }
}

/** บิลค้างจ่ายหรือข้ามได้ทุกโหมด (เปลี่ยน REMIND เป็น AUTO ตอนมีบิลค้างได้) แต่รอบที่ระบบจะลงให้เองทำไม่ได้ */
function assertUserCanClose({ status, recurringItem }: Round) {
  if (status === 'UPCOMING' && recurringItem.mode === 'AUTO') {
    throw new ConflictException('ระบบจะลงบัญชีรอบนี้ให้เองเมื่อถึงวันครบกำหนด');
  }
}

/** จบรอบก่อนถึงกำหนดแล้วต้องมีรอบถัดไปทันที ไม่รอ cron (spec ข้อ 10 F2) */
async function closeRound(
  tx: Prisma.TransactionClient,
  round: Round,
  data: { status: 'PAID'; transactionId: string } | { status: 'SKIPPED' },
) {
  await tx.recurringOccurrence.update({ where: { id: round.id }, data });
  if (round.status !== 'UPCOMING') return;
  await openRoundAfter(tx, round.recurringItem, round.dueDate);
  await settleRounds(tx, round.recurringItem, todayInBangkok());
}
