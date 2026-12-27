import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { AiModule } from '../ai/ai.module';
import { StorageModule } from '../storage/storage.module';
import { SlipReader } from './slip-reader';
import { ReceiptController } from './receipt.controller';
import { ReceiptService } from './receipt.service';
import { UploadCooldown } from './upload-cooldown';

@Module({
  imports: [StorageModule, AiModule],
  controllers: [ReceiptController],
  providers: [ReceiptService, SlipReader, UploadCooldown],
})
export class ReceiptModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(noStore).forRoutes(ReceiptController);
  }
}

/** middleware ทำก่อน guard คำตอบที่เป็น error จึงได้ header ด้วย (spec ข้อ 9) */
function noStore(_request: Request, response: Response, next: NextFunction) {
  response.setHeader('Cache-Control', 'no-store');
  next();
}
