import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { SlipAi } from './slip-ai';

@Module({
  providers: [
    {
      provide: SlipAi,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new SlipAi(config.get('ANTHROPIC_API_KEY', { infer: true })),
    },
  ],
  exports: [SlipAi],
})
export class AiModule {}
