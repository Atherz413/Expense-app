import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { noStore } from '../common/no-store';
import { HealthController } from './health.controller';

@Module({ controllers: [HealthController] })
export class HealthModule implements NestModule {
  /** คำตอบที่ถูก cache บอกไม่ได้ว่า api เปิดอยู่จริง */
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(noStore).forRoutes(HealthController);
  }
}
