import { BadRequestException, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { ApiExceptionFilter } from './common/api-exception.filter';
import type { Env } from './config/env';

/** rawBody: ลายเซ็นของ LINE ตรวจจาก byte ที่ได้รับมาตรงๆ */
export const APP_OPTIONS = { rawBody: true };

/** ใช้ทั้งใน main.ts และ test เพื่อให้ test รันกับแอปที่ตั้งค่าเหมือนจริง */
export function configureApp(app: NestExpressApplication) {
  const config = app.get<ConfigService<Env, true>>(ConfigService);

  app.set('trust proxy', config.get('TRUST_PROXY_HOPS', { infer: true }));
  app.use(helmet());
  app.enableCors({ origin: [config.get('WEB_ORIGIN', { infer: true })] });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalPipes(createValidationPipe());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('Expense API').setVersion('1.0').addBearerAuth().build(),
  );
  SwaggerModule.setup('docs', app, document, { jsonDocumentUrl: 'docs-json' });
}

/** field ที่ไม่อยู่ใน schema ถูก z.object() ตัดทิ้ง (whitelist) */
function createValidationPipe() {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new BadRequestException({
        message: 'ข้อมูลไม่ถูกต้อง',
        details: issues.map((issue) => ({
          path: (issue.path ?? [])
            .map((segment) => String(typeof segment === 'object' ? segment.key : segment))
            .join('.'),
          message: issue.message,
        })),
      }),
  });
}
