import { createHmac } from 'node:crypto';
import { LineClient, type LineMessage } from '../../src/line/line-client';

const CHANNEL_SECRET = 'fake-channel-secret';

type Push = { to: string; texts: string[]; urls: string[]; retryKey: string };

/** แทน LINE ใน test เท่านั้น ตรวจลายเซ็นด้วยโค้ดจริง แต่ไม่ส่งอะไรออกจากเครื่อง */
export class FakeLineClient extends LineClient {
  pushes: Push[] = [];
  replies: { replyToken: string; text: string }[] = [];
  profileChecks: string[] = [];
  /** ทำงานหลังจด push ใช้ค้างการส่ง เปลี่ยนข้อมูลระหว่างส่ง หรือโยน LineError */
  onPush: (push: Push) => Promise<void> | void = () => undefined;
  onProfileCheck: () => Promise<boolean> | boolean = () => true;

  constructor() {
    super({ channelSecret: CHANNEL_SECRET, accessToken: 'fake', basicId: '@fake' }, () => {
      throw new Error('test must not call LINE');
    });
  }

  reset(): void {
    this.pushes = [];
    this.replies = [];
    this.profileChecks = [];
    this.onPush = () => undefined;
    this.onProfileCheck = () => true;
  }

  sign = (body: string) => createHmac('sha256', CHANNEL_SECRET).update(body).digest('base64');

  override async push(to: string, messages: LineMessage[], retryKey: string): Promise<void> {
    const push = {
      to,
      texts: messages.map((message) => message.text),
      urls: messages.map((message) => message.url),
      retryKey,
    };
    this.pushes.push(push);
    await this.onPush(push);
  }

  override reply(replyToken: string, text: string): Promise<void> {
    this.replies.push({ replyToken, text });
    return Promise.resolve();
  }

  override async isFriend(lineUserId: string): Promise<boolean> {
    this.profileChecks.push(lineUserId);
    return this.onProfileCheck();
  }
}
