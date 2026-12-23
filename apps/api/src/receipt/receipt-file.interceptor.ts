import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { RECEIPT_MAX_BYTES } from '@expense/shared';
import type { AuthenticatedRequest } from '../common/auth-decorators';
import { uploadInProgress } from './upload-in-progress';

const MAX_READING_PER_USER = 3;

/** เก็บใน memory ไม่เขียนลงดิสก์ / หยุดอ่านทันทีที่เกิน ไม่รอจนจบไฟล์ */
const MulterInterceptor = FileInterceptor('file', {
  limits: { fileSize: RECEIPT_MAX_BYTES, files: 1, fields: 5, fieldSize: 1024 },
});

/**
 * รับรูป 1 ไฟล์ในช่อง file แล้วแปลข้อความ error ของ multer เป็นไทย
 * จำกัดคำขอที่กำลังอ่านไฟล์ต่อผู้ใช้ เพราะแต่ละคำขอค้างไฟล์ไว้ใน memory ได้ถึง 5 MB (spec ข้อ 9)
 */
@Injectable()
export class ReceiptFileInterceptor extends MulterInterceptor {
  private readonly reading = new Map<string, number>();

  override async intercept(context: ExecutionContext, next: CallHandler) {
    const userId = context.switchToHttp().getRequest<AuthenticatedRequest>().user.id;
    const reading = this.reading.get(userId) ?? 0;
    if (reading >= MAX_READING_PER_USER) throw uploadInProgress();

    this.reading.set(userId, reading + 1);
    try {
      // จบเมื่ออ่านไฟล์เสร็จ ไม่ได้รอ handler
      return await super.intercept(context, next);
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      if (error.getStatus() === (HttpStatus.PAYLOAD_TOO_LARGE as number)) {
        throw new PayloadTooLargeException('ไฟล์ใหญ่เกิน 5 MB');
      }
      throw new BadRequestException('รูปแบบคำขอไม่ถูกต้อง');
    } finally {
      this.release(userId);
    }
  }

  private release(userId: string) {
    const left = (this.reading.get(userId) ?? 0) - 1;
    if (left > 0) this.reading.set(userId, left);
    else this.reading.delete(userId);
  }
}
