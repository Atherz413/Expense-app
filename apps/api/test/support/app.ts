import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CLIENT_IP_HEADER, INTERNAL_SECRET_HEADER } from '@expense/shared';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { SlipAi } from '../../src/ai/slip-ai';
import { ReceiptStorage } from '../../src/storage/receipt-storage';
import type { FakeReceiptStorage } from './fake-receipt-storage';
import type { FakeSlipAi } from './fake-slip-ai';

/** ไม่ส่ง receiptStorage / slipAi = ปิดอยู่ (support/env.ts ล้างค่า R2_* และ ANTHROPIC_API_KEY ไว้) */
export async function createTestApp(
  controllers: Type[] = [],
  receiptStorage?: FakeReceiptStorage,
  slipAi?: FakeSlipAi,
): Promise<NestExpressApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule], controllers });
  if (receiptStorage) builder.overrideProvider(ReceiptStorage).useValue(receiptStorage);
  if (slipAi) builder.overrideProvider(SlipAi).useValue(slipAi);
  const module = await builder.compile();
  const app = module.createNestApplication<NestExpressApplication>();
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
