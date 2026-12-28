import type { NestExpressApplication } from '@nestjs/platform-express';
import { type LineLink, lineLinkSchema } from '@expense/shared';
import request from 'supertest';
import type { Account } from './account';
import type { FakeLineClient } from './fake-line-client';

/** userId ของ LINE ที่ไม่ซ้ำกัน เช่น lineAccount(1) */
export const lineAccount = (number: number) => `U${number.toString(16).padStart(32, '0')}`;

let eventCount = 0;
type EventOptions = {
  id?: string;
  source?: object;
  timestamp?: number;
  isRedelivery?: boolean;
};

const event = (from: string, content: object, options: EventOptions = {}) => {
  eventCount += 1;
  return {
    mode: 'active',
    webhookEventId: options.id ?? `event-${eventCount}`,
    timestamp: options.timestamp ?? Date.now(),
    deliveryContext: { isRedelivery: options.isRedelivery ?? false },
    source: options.source ?? { type: 'user', userId: from },
    ...content,
  };
};

export const chat = (from: string, text: string, options?: EventOptions) =>
  event(
    from,
    {
      type: 'message',
      replyToken: `reply-${eventCount + 1}`,
      message: { type: 'text', id: '1', quoteToken: 'q', text },
    },
    options,
  );
export const block = (from: string, options?: EventOptions) =>
  event(from, { type: 'unfollow' }, options);

/** ส่งแบบเดียวกับ LINE Platform พร้อมลายเซ็นที่ถูก */
export const sendEvents = (
  app: NestExpressApplication,
  line: FakeLineClient,
  events: object[],
  signature?: string,
) => {
  const body = JSON.stringify({ destination: lineAccount(0), events });
  return request(app.getHttpServer())
    .post('/line/webhook')
    .set('content-type', 'application/json; charset=utf-8')
    .set('x-line-signature', signature ?? line.sign(body))
    .send(body);
};

export async function getLink(user: Account): Promise<LineLink> {
  const response = await user.api.get('/line/link').expect(200);
  return lineLinkSchema.strict().parse(response.body);
}

export async function requestCode(user: Account): Promise<string> {
  const response = await user.api.post('/line/link-code').expect(201);
  return lineLinkSchema.strict().parse(response.body).code?.value ?? '';
}

/** ผูกผ่านแชทเหมือนผู้ใช้จริง */
export async function linkLine(
  app: NestExpressApplication,
  line: FakeLineClient,
  user: Account,
  account = lineAccount(1),
): Promise<void> {
  await sendEvents(app, line, [chat(account, await requestCode(user))]).expect(200);
}
