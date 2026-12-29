import { Test } from '@nestjs/testing';
import { HealthController } from './health.controller';

// สร้างโดยไม่มี PrismaModule: ถ้าวันหนึ่ง controller นี้ใช้ DB จะสร้างไม่ได้ (spec ข้อ 11)
test('needs nothing else, so it works while the database is down', async () => {
  const module = await Test.createTestingModule({ controllers: [HealthController] }).compile();
  expect(module.get(HealthController).check()).toEqual({ status: 'ok' });
});
