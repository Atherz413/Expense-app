import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { LineClient } from './line-client';
import { readLineSettings } from './line-settings';

@Module({
  providers: [
    {
      provide: LineClient,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new LineClient(
          readLineSettings({
            LINE_CHANNEL_SECRET: config.get('LINE_CHANNEL_SECRET', { infer: true }),
            LINE_CHANNEL_ACCESS_TOKEN: config.get('LINE_CHANNEL_ACCESS_TOKEN', { infer: true }),
            LINE_BASIC_ID: config.get('LINE_BASIC_ID', { infer: true }),
          }),
        ),
    },
  ],
})
export class LineModule {}
