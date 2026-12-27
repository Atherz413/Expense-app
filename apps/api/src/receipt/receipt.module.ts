import { Module } from '@nestjs/common';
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
export class ReceiptModule {}
