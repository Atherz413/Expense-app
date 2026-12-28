import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CLIENT_IP_HEADER, INTERNAL_SECRET_HEADER } from '@expense/shared';
import { AppModule } from '../../src/app.module';
import { APP_OPTIONS, configureApp } from '../../src/app.setup';
import { SlipAi } from '../../src/ai/slip-ai';
import { LineClient } from '../../src/line/line-client';
import { ReceiptStorage } from '../../src/storage/receipt-storage';
import type { FakeLineClient } from './fake-line-client';
import type { FakeReceiptStorage } from './fake-receipt-storage';
import type { FakeSlipAi } from './fake-slip-ai';

/** ไม่ส่ง receiptStorage / slipAi / line = ปิดอยู่ (support/env.ts ล้างค่า env ของทั้งสามไว้) */
export async function createTestApp(
  controllers: Type[] = [],
  receiptStorage?: FakeReceiptStorage,
  slipAi?: FakeSlipAi,
  line?: FakeLineClient,
): Promise<NestExpressApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule], controllers });
  if (receiptStorage) builder.overrideProvider(ReceiptStorage).useValue(receiptStorage);
  if (slipAi) builder.overrideProvider(SlipAi).useValue(slipAi);
  if (line) builder.overrideProvider(LineClient).useValue(line);
  const module = await builder.compile();
  const app = module.createNestApplication<NestExpressApplication>(APP_OPTIONS);
  configureApp(app);
  await app.init();
  return app;
}

/** header แบบที่ Next ส่งมา ใช้แยก IP ของแต่ละ test ไม่ให้ rate limit นับรวมกัน */
export function fromIp(ip: string): Record<string, string> {
  return {
    [INTERNAL_SECRET_HEADER]: process.env.INTERNAL_API_SECRET ?? '',
    [CLIENT_IP_HEADER]: ip,
  };
}
