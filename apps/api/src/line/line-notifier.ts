import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { addDays, APP_TIME_ZONE, hourInBangkok, todayInBangkok } from '@expense/shared';
import { fromDbDate, toDbDate } from '../common/db-date';
import { errorCode } from '../common/error-code';
import type { Env } from '../config/env';
import type { LineNotificationType, OccurrenceStatus, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { markNotified } from '../recurring/line-notified';
import { LineClient, LineError, type LineProblem, MESSAGES_PER_PUSH } from './line-client';
import { describeRound, recurringItemUrl, retryKeyOf } from './line-messages';

const SEND_HOUR = 9;
/** ตามส่งก่อนเวลานี้เท่านั้น ไม่ส่งตอนดึก */
const QUIET_HOUR = 21;
/** push นานสุดราว 21 วินาที (10 + พัก 1 + 10) ค่าเริ่มต้นของ Prisma คือ 5 วินาที */
const TRANSACTION_TIMEOUT_MS = 30_000;
const MAX_SAVE_TRIES = 3;
/** 10 รายการต่อคนต่อรอบ คนเดียวจึงใช้โควต้าของทุกคนหมดในรอบเดียวไม่ได้ (spec ข้อ 10 F2) */
const MAX_PUSHES_PER_USER = 2;

/** คนถัดไปก็จะเจอเหมือนกัน หยุดทั้งรอบ รอบถัดไปค่อยลองใหม่ */
const STOP_ALL: LineProblem[] = ['disabled', 'auth', 'quota', 'rate-limit'];

const ROUND_INCLUDE = {
  transaction: { select: { amount: true } },
  recurringItem: { include: { user: { select: { lineUserId: true } } } },
} satisfies Prisma.RecurringOccurrenceInclude;
type Round = Prisma.RecurringOccurrenceGetPayload<{ include: typeof ROUND_INCLUDE }>;
type Notified = { occurrenceId: string; type: LineNotificationType };

@Injectable()
export class LineNotifier {
  private readonly logger = new Logger(LineNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly line: LineClient,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** ส่งทุกอย่างที่ยังไม่ได้ส่ง (spec ข้อ 10 F2) รันซ้ำหรือพร้อมกันหลายเครื่องได้ / ไม่ throw */
  @Cron(`0 ${SEND_HOUR} * * *`, { timeZone: APP_TIME_ZONE })
  async run(): Promise<void> {
    if (!this.line.isEnabled) return;
    try {
      const today = todayInBangkok();
      for (const userId of await this.findUsers(today)) {
        if (!(await this.notify(userId, today))) return;
      }
    } catch (error) {
      this.logger.error(`หาแจ้งเตือนที่ต้องส่งไม่สำเร็จ (${errorCode(error)})`);
    }
  }

  /** main.ts เรียกตอน api เริ่ม เผื่อปิดอยู่ตอน 09:00 */
  async catchUp(): Promise<void> {
    const hour = hourInBangkok();
    if (hour >= SEND_HOUR && hour < QUIET_HOUR) await this.run();
  }

  private async findUsers(today: string): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: {
        ...CAN_RECEIVE,
        recurringItems: { some: { deletedAt: null, occurrences: { some: unsent(today) } } },
      },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    return users.map((user) => user.id);
  }

  /** false = หยุดทั้งรอบ / คนนี้ส่งไม่ได้ไม่ทำให้คนอื่นไม่ได้รับ */
  private async notify(userId: string, today: string): Promise<boolean> {
    try {
      for (let push = 0; push < MAX_PUSHES_PER_USER; push += 1) {
        if ((await this.sendNext(userId, today)) < MESSAGES_PER_PUSH) break;
      }
      return true;
    } catch (error) {
      if (!(error instanceof LineError)) {
        this.logger.error(`ส่ง LINE ให้ผู้ใช้ ${userId} ไม่สำเร็จ (${errorCode(error)})`);
        return true;
      }
      const mustStop = STOP_ALL.includes(error.problem);
      const scope = mustStop ? 'หยุดส่ง LINE ทั้งรอบ' : 'ส่ง LINE ไม่สำเร็จ';
      this.logger.error(`${scope} ที่ผู้ใช้ ${userId} (${error.describe()})`);
      return !mustStop;
    }
  }

  /**
   * ส่ง 1 push แล้วจดว่าส่งแล้ว คืนจำนวนรายการที่ส่ง
   * lock อยู่ตลอดการส่ง อีกเครื่องหรืออีกรอบที่มาพร้อมกันจึงข้ามคนนี้ ไม่ใช้ lockUser เพราะจะขวางผู้ใช้บันทึกรายการ
   */
  private async sendNext(userId: string, today: string): Promise<number> {
    let accepted: Notified[] = [];
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          if (!(await tryLock(tx, userId))) return 0;
          // อ่านหลัง lock: อาจเพิ่งจ่าย ข้าม ยกเลิกการผูก หรือถูกระงับ
          const rounds = await findNextRounds(tx, userId, today);
          const to = rounds[0]?.recurringItem.user.lineUserId;
          if (!to) return 0;
          const notified = rounds.map((round) => ({
            occurrenceId: round.id,
            type: typeOf(round, today),
          }));
          const messages = rounds.map((round) => this.toMessage(round, today));
          const roundIds = notified.map((row) => `${row.occurrenceId}:${row.type}`);
          await this.line.push(to, messages, retryKeyOf(to, roundIds, messages), async () => {
            // ลองซ้ำช้ากว่าครั้งแรกได้ถึง 11 วินาที ผู้ใช้อาจเพิ่งยกเลิก ผูก LINE อื่น หรือถูกระงับ
            const where = { id: userId, lineUserId: to, status: 'ACTIVE' as const };
            return (await tx.user.count({ where })) > 0;
          });
          accepted = notified;
          await markNotified(tx, notified);
          return notified.length;
        },
        { timeout: TRANSACTION_TIMEOUT_MS },
      );
    } catch (error) {
      if (accepted.length === 0) throw error;
      // LINE รับไปแล้วแต่ transaction หมดเวลาหรือหลุด ต้องจดให้ได้ ไม่งั้นพรุ่งนี้ส่งซ้ำ
      await this.saveAccepted(accepted);
      return accepted.length;
    }
  }

  private async saveAccepted(accepted: Notified[], triesLeft = MAX_SAVE_TRIES): Promise<void> {
    try {
      await this.prisma.$transaction((tx) => markNotified(tx, accepted));
    } catch (error) {
      if (triesLeft <= 1) throw error;
      await this.saveAccepted(accepted, triesLeft - 1);
    }
  }

  private toMessage(round: Round, today: string) {
    const { recurringItem: item, transaction } = round;
    return {
      text: describeRound(
        {
          type: typeOf(round, today),
          name: item.name,
          dueDate: fromDbDate(round.dueDate),
          amount: (transaction?.amount ?? item.amount).toFixed(2),
        },
        today,
      ),
      url: recurringItemUrl(this.config.get('WEB_ORIGIN', { infer: true }), item.id),
    };
  }
}

const CAN_RECEIVE = { status: 'ACTIVE', lineUserId: { not: null } } satisfies Prisma.UserWhereInput;

/** รอบที่ยังไม่มีแถวของประเภทที่ต้องส่งตอนนี้ แต่ละรอบเข้าได้ข้อเดียว ตรงกับ typeOf */
const without = (type: LineNotificationType) => ({ lineNotifications: { none: { type } } });

/** เตือนล่วงหน้าเฉพาะวันนั้นพอดี เลยวันแล้วไม่ส่งย้อนหลัง */
function dueSoon(today: string): Prisma.RecurringOccurrenceWhereInput {
  const billDueOn = (date: string) => ({
    status: 'UPCOMING' as const,
    dueDate: toDbDate(date),
    recurringItem: { mode: 'REMIND' as const },
  });
  return {
    deletedAt: null,
    OR: [
      { ...billDueOn(today), ...without('DUE_TODAY') },
      { ...billDueOn(addDays(today, 3)), ...without('DUE_IN_3_DAYS') },
    ],
  };
}

/** ส่งย้อนหลังได้ */
const BACKLOG = {
  deletedAt: null,
  OR: [
    // ผู้ใช้จ่ายเองมีแถวอยู่แล้ว ที่เหลือจึงเป็นรอบที่ระบบลงบัญชีให้
    { status: 'PAID', ...without('AUTO_PAID') },
    { status: 'OVERDUE', ...without('OVERDUE') },
  ],
} satisfies Prisma.RecurringOccurrenceWhereInput;

const unsent = (today: string) => ({ OR: [dueSoon(today), BACKLOG] });

/** ครบกำหนดวันนี้ → อีก 3 วัน → ของค้างเก่าสุดก่อน: 2 อย่างแรกไม่ได้ส่งวันนี้ก็ไม่ได้ส่งเลย */
async function findNextRounds(
  tx: Prisma.TransactionClient,
  userId: string,
  today: string,
): Promise<Round[]> {
  const find = (where: Prisma.RecurringOccurrenceWhereInput, take: number) =>
    tx.recurringOccurrence.findMany({
      where: { AND: [where, { recurringItem: { userId, deletedAt: null, user: CAN_RECEIVE } }] },
      include: ROUND_INCLUDE,
      orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
      take,
    });
  const urgent = await find(dueSoon(today), MESSAGES_PER_PUSH);
  const free = MESSAGES_PER_PUSH - urgent.length;
  return free > 0 ? [...urgent, ...(await find(BACKLOG, free))] : urgent;
}

function typeOf(
  round: { status: OccurrenceStatus; dueDate: Date },
  today: string,
): LineNotificationType {
  if (round.status === 'PAID') return 'AUTO_PAID';
  if (round.status === 'OVERDUE') return 'OVERDUE';
  return fromDbDate(round.dueDate) === today ? 'DUE_TODAY' : 'DUE_IN_3_DAYS';
}

/** ปล่อยเองเมื่อจบ transaction หรือ connection หลุด */
async function tryLock(tx: Prisma.TransactionClient, userId: string): Promise<boolean> {
  const [row] = await tx.$queryRaw<{ locked: boolean }[]>`
    SELECT pg_try_advisory_xact_lock(hashtextextended(${`line-notify:${userId}`}, 0)) AS locked`;
  return row?.locked === true;
}
