import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { errorCode } from '../common/error-code';
import { ExpiringMap } from '../common/expiring-map';
import { LineClient, LineError } from './line-client';
import { LineLinkService, type LinkResult } from './line-link.service';
import { LinkAttempts } from './link-attempts';

const REPLIES: Record<LinkResult | 'wait', string> = {
  linked: 'ผูก LINE สำเร็จ จะแจ้งเตือนรายการประจำทุกวันเวลา 09:00',
  'invalid-code': 'รหัสไม่ถูกต้องหรือหมดอายุ กรุณาขอรหัสใหม่ในหน้าตั้งค่า',
  'already-linked': 'LINE นี้ผูกกับแอปอยู่แล้ว',
  'used-by-another-account': 'LINE นี้ผูกกับบัญชีอื่นอยู่แล้ว ยกเลิกการผูกในบัญชีนั้นก่อน',
  wait: 'ลองผิดหลายครั้งเกินไป กรุณารอ 10 นาที',
};

/** unfollow ที่เก่ากว่านี้อาจมาหลังผู้ใช้กลับมาผูกใหม่แล้ว */
const FRESH_MS = 60_000;

const eventFields = {
  webhookEventId: z.string(),
  timestamp: z.number(),
  deliveryContext: z.object({ isRedelivery: z.boolean() }),
  // เฉพาะแชทส่วนตัว รหัสที่พิมพ์ในกลุ่มหรือห้องแชทต้องไม่มีผล
  source: z.object({
    type: z.literal('user'),
    userId: z.string().regex(/^U[0-9a-f]{32}$/),
  }),
};
const eventSchema = z.discriminatedUnion('type', [
  z.object({
    ...eventFields,
    type: z.literal('message'),
    replyToken: z.string(),
    message: z.object({
      type: z.literal('text'),
      text: z
        .string()
        .trim()
        .regex(/^\d{6}$/),
    }),
  }),
  z.object({ ...eventFields, type: z.literal('unfollow') }),
]);
type LineEvent = z.infer<typeof eventSchema>;
type Reply = { replyToken: string; text: string };

@Injectable()
export class LineWebhookService {
  private readonly logger = new Logger(LineWebhookService.name);
  private readonly attempts = new LinkAttempts();
  /** LINE อาจส่ง event เดิมซ้ำ */
  private readonly handled = new ExpiringMap<true>({ maxSize: 1_000, ttlMs: 24 * 60 * 60_000 });

  constructor(
    private readonly links: LineLinkService,
    private readonly line: LineClient,
  ) {}

  /**
   * เขียน DB ให้เสร็จก่อนตอบ LINE: DB ล้มแล้วตอบ 500 LINE จะส่งมาใหม่
   * ส่วนการเรียก LINE กลับไม่รอ จะได้ตอบ 200 เร็ว (spec ข้อ 10 F2)
   */
  async handle(events: unknown[]): Promise<void> {
    const replies: Reply[] = [];
    try {
      for (const raw of events) {
        // event ชนิดอื่นและข้อความที่ไม่ใช่รหัส ไม่ต้องทำอะไรและไม่ตอบ
        const event = eventSchema.safeParse(raw).data;
        if (!event || this.handled.get(event.webhookEventId)) continue;
        const reply = await this.process(event);
        this.handled.set(event.webhookEventId, true);
        if (reply) replies.push(reply);
      }
    } finally {
      for (const reply of replies) void this.send(reply);
    }
  }

  private async process(event: LineEvent): Promise<Reply | null> {
    const { userId: lineUserId } = event.source;
    if (event.type === 'message') {
      const result = await this.tryCode(event.message.text, lineUserId);
      return result && { replyToken: event.replyToken, text: REPLIES[result] };
    }
    const isFresh = !event.deliveryContext.isRedelivery && Date.now() - event.timestamp <= FRESH_MS;
    if (isFresh) await this.links.unlinkLineAccount(lineUserId);
    else void this.unlinkIfStillBlocked(lineUserId);
    return null;
  }

  private async tryCode(code: string, lineUserId: string): Promise<LinkResult | 'wait' | null> {
    const step = this.attempts.start(lineUserId);
    if (step === 'ignore') return null;
    if (step === 'wait') return 'wait';
    try {
      const result = await this.links.linkByCode(code, lineUserId);
      // คืนแค่ครั้งนี้ ไม่ล้างทั้งหมด ไม่งั้นผูกด้วยรหัสของตัวเองสลับกับการเดาได้ไม่จำกัด
      if (result === 'linked') this.attempts.undo(lineUserId);
      return result;
    } catch (error) {
      this.attempts.undo(lineUserId);
      throw error;
    }
  }

  private async unlinkIfStillBlocked(lineUserId: string): Promise<void> {
    try {
      if (!(await this.line.isFriend(lineUserId))) await this.links.unlinkLineAccount(lineUserId);
    } catch (error) {
      this.logger.warn(`ตรวจว่ายังบล็อกอยู่ไหมไม่สำเร็จ (${describe(error)})`);
    }
  }

  private async send({ replyToken, text }: Reply): Promise<void> {
    try {
      await this.line.reply(replyToken, text);
    } catch (error) {
      this.logger.warn(`ตอบกลับในแชทไม่สำเร็จ (${describe(error)})`);
    }
  }
}

const describe = (error: unknown) =>
  error instanceof LineError ? error.describe() : errorCode(error);
