import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiError } from '@expense/shared';
import type { Request, Response } from 'express';

type ErrorContent = Pick<ApiError, 'statusCode' | 'message' | 'details'>;

/** ทำให้ทุก error ออกมาเป็นรูปแบบเดียว (spec ข้อ 11) */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    // ตัด query string ทิ้ง เพราะอาจมีข้อมูลของผู้ใช้
    const path = request.originalUrl.split('?')[0] ?? '';
    const content = toErrorContent(exception);

    if (content.statusCode >= 500) {
      this.logger.error(`${request.method} ${path} ${describeForLog(exception)}`);
    }

    const body: ApiError = {
      statusCode: content.statusCode,
      error: STATUS_CODES[content.statusCode] ?? 'Error',
      message: content.message,
      ...(content.details && { details: content.details }),
      timestamp: new Date().toISOString(),
      path,
    };
    http.getResponse<Response>().status(content.statusCode).json(body);
  }
}

function toErrorContent(exception: unknown): ErrorContent {
  if (exception instanceof HttpException) {
    const response = exception.getResponse();
    const details =
      typeof response === 'object' && 'details' in response
        ? (response.details as ApiError['details'])
        : undefined;
    return { statusCode: exception.getStatus(), message: exception.message, details };
  }
  if (isRequestParsingError(exception)) {
    return { statusCode: exception.status, message: 'รูปแบบคำขอไม่ถูกต้อง' };
  }
  return {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'เกิดข้อผิดพลาดในระบบ กรุณาลองใหม่',
  };
}

/** error จาก body parser ของ express เช่น JSON ผิดรูปแบบ หรือ body ใหญ่เกิน */
function isRequestParsingError(exception: unknown): exception is Error & { status: number } {
  return (
    exception instanceof Error &&
    'status' in exception &&
    typeof exception.status === 'number' &&
    exception.status >= 400 &&
    exception.status < 500
  );
}

/** ไม่ log ข้อความของ error เพราะของ Prisma มีข้อมูลในแถวติดมาด้วย เช่น อีเมล หรือ hash ของรหัสผ่าน */
function describeForLog(exception: unknown): string {
  if (!(exception instanceof Error)) return 'non-error thrown';
  const code = 'code' in exception ? ` ${String(exception.code)}` : '';
  const frames = exception.stack?.split('\n').filter((line) => /^\s+at /.test(line)) ?? [];
  return [`${exception.name}${code}`, ...frames].join('\n');
}
