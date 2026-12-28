import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { StorageModule } from '../storage/storage.module';
import { SlipReader } from './slip-reader';
import { noStore } from '../common/no-store';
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
