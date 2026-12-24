import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { ReceiptController } from './receipt.controller';
import { ReceiptService } from './receipt.service';
import { UploadCooldown } from './upload-cooldown';

@Module({
  imports: [StorageModule],
  controllers: [ReceiptController],
  providers: [ReceiptService, UploadCooldown],
})
export class ReceiptModule {}
