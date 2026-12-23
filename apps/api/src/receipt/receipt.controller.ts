import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { receiptSchema, uploadReceiptIdSchema } from '@expense/shared';
import { ApiErrors, USER_ENDPOINT_ERRORS } from '../common/api-docs';
import { CurrentUserId, Roles } from '../common/auth-decorators';
import { ReceiptFileInterceptor } from './receipt-file.interceptor';
import { ReceiptService } from './receipt.service';

const STORAGE_DOWN = { 503: 'ที่เก็บรูปใช้งานไม่ได้ หรือยังไม่ได้ตั้งค่า R2' };

@ApiTags('Receipt')
@ApiBearerAuth()
@Roles('USER')
@Controller('receipts')
export class ReceiptController {
  constructor(private readonly receipts: ReceiptService) {}

  @Post()
  @UseInterceptors(ReceiptFileInterceptor)
  @ApiOperation({
    summary: 'อัปโหลดรูปสลิป JPG / PNG / WEBP ไม่เกิน 5 MB',
    description:
      'id (ไม่บังคับ) เป็น UUID v7 ที่หน้าเว็บสุ่มตอนเลือกรูป ส่งซ้ำด้วย id เดิมได้สลิปเดิม ไม่นับลิมิตเพิ่ม / ไม่ส่ง id มา api สร้างให้และไม่กันซ้ำ',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
        id: { type: 'string', format: 'uuid', description: 'UUID v7 ไม่ส่งก็ได้' },
      },
    },
  })
  @ApiCreatedResponse({ standardSchema: receiptSchema })
  @ApiErrors({
    400: 'ไม่มีไฟล์ ไฟล์ผิดชนิด เปิดไม่ได้ เกิน 50 ล้าน pixel หรือ id ไม่ใช่ UUID v7',
    ...USER_ENDPOINT_ERRORS,
    404: 'id นี้เป็นของสลิปที่ลบแล้วหรือของผู้ใช้อื่น',
    413: 'ไฟล์ใหญ่เกิน 5 MB',
    429: 'อัปโหลดครบลิมิตของวันนี้แล้ว หรือส่งคำขอถี่เกินไป',
    ...STORAGE_DOWN,
  })
  upload(
    @CurrentUserId() userId: string,
    // อ่านทีละช่อง: ถ้าใช้ @Body({ schema }) ทั้งก้อน Swagger จะทับ @ApiBody แล้วช่องเลือกไฟล์หาย
    @Body('id', { schema: uploadReceiptIdSchema }) id: string | undefined,
    @UploadedFile() file?: { buffer: Buffer },
  ) {
    if (!file) throw new BadRequestException('กรุณาเลือกรูปสลิป');
    return this.receipts.upload(userId, file.buffer, id);
  }
}
