import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { noStore } from '../common/no-store';
import type { Env } from '../config/env';
import { LineClient } from './line-client';
import { LineLinkController } from './line-link.controller';
import { LineLinkService } from './line-link.service';
import { LineNotifier } from './line-notifier';
import { readLineSettings } from './line-settings';
import { LineWebhookController } from './line-webhook.controller';
import { LineWebhookService } from './line-webhook.service';

@Module({
  controllers: [LineLinkController, LineWebhookController],
  providers: [
    LineLinkService,
    LineWebhookService,
    LineNotifier,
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
export class LineModule implements NestModule {
  /** คำตอบมีรหัสผูก LINE ห้าม cache */
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(noStore).forRoutes(LineLinkController);
  }
}
