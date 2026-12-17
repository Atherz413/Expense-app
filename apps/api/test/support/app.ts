import type { Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { CLIENT_IP_HEADER, INTERNAL_SECRET_HEADER } from '@expense/shared';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';

export async function createTestApp(controllers: Type[] = []): Promise<NestExpressApplication> {
  const module = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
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
