import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  type CreateTransactionInput,
  createTransactionInputSchema,
  type ListTransactionsQuery,
  listTransactionsQuerySchema,
  paginatedSchema,
  type TransactionInput,
  transactionInputSchema,
  transactionSchema,
} from '@expense/shared';
import { CurrentUserId, Roles } from '../auth/decorators';
import { ApiErrors, USER_ENDPOINT_ERRORS } from '../common/api-docs';
import { idParamSchema } from '../common/id-param';
import { TransactionService } from './transaction.service';

const INVALID = { 400: 'ข้อมูลไม่ถูกต้อง' };
const NOT_FOUND = { 404: 'ไม่พบรายการนี้' };

@ApiTags('Transaction')
@ApiBearerAuth()
@Roles('USER')
@Controller('transactions')
export class TransactionController {
  constructor(private readonly transactions: TransactionService) {}

  @Get()
  @ApiOperation({ summary: 'รายการของผู้ใช้ ใหม่ไปเก่า แบ่งหน้า ไม่ส่ง from / to = ทุกวัน' })
  @ApiOkResponse({ standardSchema: paginatedSchema(transactionSchema) })
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS })
  list(
    @CurrentUserId() userId: string,
    @Query({ schema: listTransactionsQuerySchema }) query: ListTransactionsQuery,
  ) {
    return this.transactions.list(userId, query);
  }

  @Post()
  @ApiOperation({
    summary: 'บันทึกรายการเอง (source = MANUAL)',
    description:
      'id (ไม่บังคับ) เป็น UUID v7 ที่หน้าเว็บสุ่มตอนเปิดฟอร์ม ส่งซ้ำด้วย id เดิมได้รายการเดิม ไม่สร้างใหม่และไม่แก้ทับ / ไม่ส่ง id มา api สร้างให้และไม่กันซ้ำ',
  })
  @ApiCreatedResponse({ standardSchema: transactionSchema })
  @ApiErrors({
    400: 'ข้อมูลไม่ถูกต้อง หมวดหรือช่องทางใช้ไม่ได้',
    ...USER_ENDPOINT_ERRORS,
    404: 'id นี้เป็นของรายการที่ลบแล้วหรือของผู้ใช้อื่น',
  })
  create(
    @CurrentUserId() userId: string,
    @Body({ schema: createTransactionInputSchema }) body: CreateTransactionInput,
  ) {
    return this.transactions.create(userId, body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'รายละเอียดรายการ' })
  @ApiOkResponse({ standardSchema: transactionSchema })
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS, ...NOT_FOUND })
  get(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.transactions.get(userId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'แก้ไขรายการ ส่งครบทุกช่อง' })
  @ApiOkResponse({ standardSchema: transactionSchema })
  @ApiErrors({
    400: 'ข้อมูลไม่ถูกต้อง หมวดหรือช่องทางใช้ไม่ได้ หรือเปลี่ยนประเภทของรายการประจำ',
    ...USER_ENDPOINT_ERRORS,
    ...NOT_FOUND,
  })
  update(
    @CurrentUserId() userId: string,
    @Param('id', { schema: idParamSchema }) id: string,
    @Body({ schema: transactionInputSchema }) body: TransactionInput,
  ) {
    return this.transactions.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'ลบรายการ พร้อมสลิปที่ผูก และข้ามรอบของรายการประจำ' })
  @ApiNoContentResponse()
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS, ...NOT_FOUND })
  delete(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.transactions.delete(userId, id);
  }
}
