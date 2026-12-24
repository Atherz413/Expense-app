import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { readR2Settings } from './r2-settings';
import { ReceiptStorage } from './receipt-storage';

@Module({
  providers: [
    {
      provide: ReceiptStorage,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const get = (name: keyof Env & `R2_${string}`) => config.get(name, { infer: true });
        return new ReceiptStorage(
          readR2Settings({
            R2_ACCOUNT_ID: get('R2_ACCOUNT_ID'),
            R2_ACCESS_KEY_ID: get('R2_ACCESS_KEY_ID'),
            R2_SECRET_ACCESS_KEY: get('R2_SECRET_ACCESS_KEY'),
            R2_BUCKET: get('R2_BUCKET'),
          }),
        );
      },
    },
  ],
  exports: [ReceiptStorage],
})
export class StorageModule {}
