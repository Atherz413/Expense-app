import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  confirmReceiptResultSchema,
  paginatedSchema,
  type PaginationQuery,
  paginationQuerySchema,
  receiptDetailSchema,
  receiptImageUrlSchema,
  receiptSchema,
  type TransactionInput,
  transactionInputSchema,
  uploadReceiptIdSchema,
} from '@expense/shared';
import { ApiErrors, USER_ENDPOINT_ERRORS } from '../common/api-docs';
import { CurrentUserId, Roles } from '../common/auth-decorators';
import { idParamSchema } from '../common/id-param';
import { ReceiptFileInterceptor } from './receipt-file.interceptor';
import { ReceiptService } from './receipt.service';
import { SlipReader } from './slip-reader';
import { UploadCooldownGuard } from './upload-cooldown';

const INVALID = { 400: 'ข้อมูลไม่ถูกต้อง' };
const NOT_FOUND = { 404: 'ไม่พบสลิปนี้' };
const STORAGE_DOWN = { 503: 'ที่เก็บรูปใช้งานไม่ได้ หรือยังไม่ได้ตั้งค่า R2' };

@ApiTags('Receipt')
@ApiBearerAuth()
@Roles('USER')
@Controller('receipts')
export class ReceiptController {
  constructor(
    private readonly receipts: ReceiptService,
    private readonly reader: SlipReader,
  ) {}

  @Get()
  @ApiOperation({ summary: 'สลิปของผู้ใช้ ใหม่ไปเก่า แบ่งหน้า' })
  @ApiOkResponse({ standardSchema: paginatedSchema(receiptSchema) })
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS })
  list(
    @CurrentUserId() userId: string,
    @Query({ schema: paginationQuerySchema }) query: PaginationQuery,
  ) {
    return this.receipts.list(userId, query);
  }

  @Post()
  @UseGuards(UploadCooldownGuard)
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
    400: 'ไม่มีไฟล์ ไฟล์ผิดชนิด เปิดไม่ได้ เกิน 50 ล้าน pixel (progressive 16 ล้าน) เกิน 50 scan หรือ id ไม่ใช่ UUID v7',
    ...USER_ENDPOINT_ERRORS,
    404: 'id นี้เป็นของสลิปที่ลบแล้วหรือของผู้ใช้อื่น',
    409: 'ผู้ใช้คนนี้กำลังอัปโหลดอีกใบอยู่ หรือกำลังส่งไฟล์อยู่ 3 คำขอ ส่ง id เดิมใหม่ได้หลังใบแรกจบ',
    413: 'ไฟล์ใหญ่เกิน 5 MB',
    429: 'อัปโหลดครบลิมิตของวันนี้แล้ว ส่งคำขอถี่เกินไป หรือรูปก่อนหน้าทำให้การย่อรูปถูกหยุด (รอ 1 นาที)',
    503: `${STORAGE_DOWN[503]} มีรูปรอย่อเต็มคิว หรือเปิด process ย่อรูปไม่ได้`,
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

  @Get(':id')
  @ApiOperation({ summary: 'รายละเอียดสลิป รวมค่าที่ AI อ่านได้ (รูปขอจาก image-url)' })
  @ApiOkResponse({ standardSchema: receiptDetailSchema })
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS, ...NOT_FOUND })
  get(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.receipts.get(userId, id);
  }

  @Get(':id/image-url')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'ขอลิงก์ดูรูปสลิป อายุ 10 นาที',
    description: 'ใครมีลิงก์ก็เปิดรูปได้จนหมดอายุ ห้ามเก็บหรือส่งต่อ',
  })
  @ApiOkResponse({ standardSchema: receiptImageUrlSchema })
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS, ...NOT_FOUND, ...STORAGE_DOWN })
  imageUrl(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.receipts.imageUrl(userId, id);
  }

  @Post(':id/retry')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'ให้ AI อ่านสลิปที่อ่านไม่สำเร็จอีกครั้ง',
    description: 'ได้ 3 ครั้งต่อสลิป / ใบที่รออ่านหรือกำลังอ่านอยู่ได้สลิปเดิม ไม่นับครั้ง',
  })
  @ApiOkResponse({ standardSchema: receiptSchema })
  @ApiErrors({
    400: 'ลองใหม่ครบ 3 ครั้งแล้ว หรือข้อมูลไม่ถูกต้อง',
    ...USER_ENDPOINT_ERRORS,
    ...NOT_FOUND,
    409: 'สลิปนี้อ่านสำเร็จหรือยืนยันไปแล้ว',
    503: 'กำลังอ่านสลิปอื่นเต็มทุกช่อง ไม่นับครั้ง',
  })
  retry(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.reader.retry(userId, id);
  }

  @Post(':id/confirm')
  @ApiOperation({
    summary: 'ยืนยันสลิปเป็นรายการ (source = RECEIPT)',
    description: 'ยืนยันซ้ำได้รายการเดิม ไม่สร้างใหม่และไม่แก้ทับ',
  })
  @ApiCreatedResponse({ standardSchema: confirmReceiptResultSchema })
  @ApiErrors({
    400: 'ข้อมูลไม่ถูกต้อง หมวดหรือช่องทางใช้ไม่ได้',
    ...USER_ENDPOINT_ERRORS,
    ...NOT_FOUND,
    409: 'กำลังอ่านสลิปอยู่',
  })
  confirm(
    @CurrentUserId() userId: string,
    @Param('id', { schema: idParamSchema }) id: string,
    @Body({ schema: transactionInputSchema }) body: TransactionInput,
  ) {
    return this.receipts.confirm(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'ลบสลิปที่ยังไม่ยืนยัน (ไฟล์รูปยังอยู่ในที่เก็บ)' })
  @ApiNoContentResponse()
  @ApiErrors({
    ...INVALID,
    ...USER_ENDPOINT_ERRORS,
    ...NOT_FOUND,
    409: 'สลิปยืนยันแล้ว ต้องลบจากรายการที่ผูกอยู่',
  })
  delete(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.receipts.delete(userId, id);
  }
}
