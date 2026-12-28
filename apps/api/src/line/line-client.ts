import { createHmac, timingSafeEqual } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import type { LineSettings } from './line-settings';

const API_URL = 'https://api.line.me/v2/bot';
const TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = 1_000;

/** LINE รับได้ 5 กล่องต่อ push และนับโควต้าเป็น 1 (spec ข้อ 10 F2) */
export const MESSAGES_PER_PUSH = 5;
/** ความยาวสูงสุดของข้อความในกล่องที่ไม่มีรูปและหัวข้อ นับแบบ UTF-16 เหมือน length */
export const MESSAGE_MAX_LENGTH = 160;

/** 1 กล่องในแชท มีปุ่ม "ดูรายการ" ไปที่ url */
export type LineMessage = { text: string; url: string };

export type LineProblem =
  'disabled' | 'timeout' | 'unavailable' | 'rate-limit' | 'quota' | 'auth' | 'rejected';

/** ลองซ้ำแล้วอาจสำเร็จ */
const RETRYABLE: LineProblem[] = ['timeout', 'unavailable', 'rate-limit'];

/** ไม่เก็บ error หรือข้อความจาก LINE ไว้ เพราะอาจมีเนื้อหาแจ้งเตือนหรือ token ติดมา (spec ข้อ 9) */
export class LineError extends Error {
  constructor(
    readonly problem: LineProblem,
    readonly status?: number,
    readonly requestId?: string,
  ) {
    super(`LINE request failed: ${problem}`);
  }

  /** ใช้ใน log ได้ ไม่มีข้อมูลของผู้ใช้ */
  describe(): string {
    return `${this.problem}, status ${this.status ?? '-'}, request ${this.requestId ?? '-'}`;
  }
}

/** ที่เดียวที่คุยกับ LINE module อื่นห้ามเรียก api.line.me เอง (CLAUDE.md ข้อ 5) */
export class LineClient {
  constructor(
    private readonly settings: LineSettings | null,
    private readonly fetch: typeof globalThis.fetch = globalThis.fetch,
    private readonly timing = { timeoutMs: TIMEOUT_MS, retryDelayMs: RETRY_DELAY_MS },
  ) {}

  get isEnabled(): boolean {
    return this.settings !== null;
  }

  get addFriendUrl(): string | null {
    return this.settings && `https://line.me/R/ti/p/${encodeURIComponent(this.settings.basicId)}`;
  }

  /** rawBody ต้องเป็น byte ที่ได้รับมาตรงๆ แปลงเป็น JSON แล้วแปลงกลับลายเซ็นจะไม่ตรง */
  isSignedByLine(rawBody: Buffer | undefined, signature: string | undefined): boolean {
    if (!this.settings || !rawBody || !signature) return false;
    const expected = createHmac('sha256', this.settings.channelSecret).update(rawBody).digest();
    const actual = Buffer.from(signature, 'base64');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  /**
   * retryKey เดิม = ข้อความเดิม LINE ไม่ส่งให้ผู้ใช้ซ้ำภายใน 24 ชั่วโมง จึงลองซ้ำได้
   * isStillWanted ถูกถามก่อนลองซ้ำ เพราะผู้รับอาจเพิ่งยกเลิกการผูกหรือถูกระงับ
   * ไม่สำเร็จโยน LineError เสมอ
   */
  async push(
    to: string,
    messages: LineMessage[],
    retryKey: string,
    isStillWanted?: () => Promise<boolean>,
  ): Promise<void> {
    const body = { to, messages: messages.map(toButtonBox) };
    await this.withRetry(
      () =>
        this.post('/message/push', body, { 'X-Line-Retry-Key': retryKey }).catch(ignoreAccepted),
      isStillWanted,
    );
  }

  /** ไม่ลองซ้ำ: reply ใช้ retry key ไม่ได้ และ token ใช้ได้ครั้งเดียว */
  async reply(replyToken: string, text: string): Promise<void> {
    await this.post('/message/reply', { replyToken, messages: [{ type: 'text', text }] });
  }

  /** false = บล็อก OA อยู่ */
  async isFriend(lineUserId: string): Promise<boolean> {
    try {
      await this.withRetry(() =>
        this.request(`/profile/${encodeURIComponent(lineUserId)}`, { method: 'GET' }),
      );
      return true;
    } catch (error) {
      if (error instanceof LineError && error.status === 404) return false;
      throw error;
    }
  }

  /** ลองซ้ำ 1 ครั้งเฉพาะปัญหาชั่วคราว (spec ข้อ 9) */
  private async withRetry(send: () => Promise<void>, canRetry = () => Promise.resolve(true)) {
    try {
      await send();
    } catch (error) {
      if (!(error instanceof LineError) || !RETRYABLE.includes(error.problem)) throw error;
      await wait(this.timing.retryDelayMs);
      if (!(await canRetry())) throw error;
      await send();
    }
  }

  private post(path: string, body: object, headers: Record<string, string> = {}) {
    return this.request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  private async request(path: string, init: RequestInit): Promise<void> {
    if (!this.settings) throw new LineError('disabled');
    const signal = AbortSignal.timeout(this.timing.timeoutMs);
    let response: Response;
    let answer: string;
    try {
      response = await this.fetch(`${API_URL}${path}`, {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${this.settings.accessToken}` },
        signal,
      });
      answer = await response.text();
    } catch {
      throw new LineError(signal.aborted ? 'timeout' : 'unavailable');
    }
    if (response.ok) return;
    throw new LineError(
      problemOf(response.status, answer),
      response.status,
      response.headers.get('x-line-request-id') ?? undefined,
    );
  }
}

const toButtonBox = ({ text, url }: LineMessage) => ({
  type: 'template',
  altText: text,
  template: {
    type: 'buttons',
    text,
    actions: [{ type: 'uri', label: 'ดูรายการ', uri: url }],
  },
});

/** 409 = LINE รับคำขอที่ใช้ retry key นี้ไปแล้ว */
function ignoreAccepted(error: unknown) {
  if (!(error instanceof LineError) || error.status !== 409) throw error;
}

function problemOf(status: number, answer: string): LineProblem {
  if (status === 401 || status === 403) return 'auth';
  // 429 ใช้ทั้งโควต้าหมดและส่งถี่เกิน แยกได้จากข้อความเท่านั้น (เช็ค 28 Dec 2026)
  if (status === 429) return answer.includes('monthly limit') ? 'quota' : 'rate-limit';
  return status >= 500 ? 'unavailable' : 'rejected';
}
