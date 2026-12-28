import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { APP_OPTIONS, configureApp } from './app.setup';
import type { Env } from './config/env';
import { LineNotifier } from './line/line-notifier';
import { SlipReader } from './receipt/slip-reader';
import { RecurringCron } from './recurring/recurring-cron';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, APP_OPTIONS);
  configureApp(app);
  app.enableShutdownHooks();
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  await app.listen(config.get('PORT', { infer: true }));
  // ตามเก็บรอบที่ตกหล่นตอน server หลับ เปิดรับ request แล้วจึงไม่ขวางการเริ่ม และ run() จับ error เอง (spec ข้อ 10 F2)
  // ส่ง LINE ทีหลัง เพราะรอบที่ตกหล่นต้องลงบัญชีก่อนถึงรู้ว่าต้องแจ้งอะไร
  void app
    .get(RecurringCron)
    .run()
    .then(() => app.get(LineNotifier).catchUp());
  // ใบที่ค้างจากตอนปิดเครื่อง ครั้งที่สองเก็บใบที่ตอนเปิดยังค้างไม่ถึง 60 วินาที (spec ข้อ 6.1)
  const slips = app.get(SlipReader);
  void slips.releaseStuck();
  setTimeout(() => void slips.releaseStuck(), 90_000).unref();
}

void bootstrap();
