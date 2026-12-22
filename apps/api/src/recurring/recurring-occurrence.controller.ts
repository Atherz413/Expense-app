import { Body, Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  type PayOccurrenceInput,
  payOccurrenceInputSchema,
  transactionSchema,
} from '@expense/shared';
import { ApiErrors, USER_ENDPOINT_ERRORS } from '../common/api-docs';
import { CurrentUserId, Roles } from '../common/auth-decorators';
import { idParamSchema } from '../common/id-param';
import { RecurringOccurrenceService } from './recurring-occurrence.service';

const INVALID = { 400: 'ข้อมูลไม่ถูกต้อง' };
const NOT_FOUND = { 404: 'ไม่พบรอบนี้' };

@ApiTags('Recurring')
@ApiBearerAuth()
@Roles('USER')
@Controller('recurring-occurrences')
export class RecurringOccurrenceController {
  constructor(private readonly occurrences: RecurringOccurrenceService) {}

  @Post(':id/pay')
  @ApiOperation({
    summary: 'บันทึกการจ่ายของรอบ สร้างรายการรายจ่าย (หมวดตามรายการประจำ)',
    description: 'ใช้กับรอบ OVERDUE หรือ UPCOMING ของ REMIND / รอบที่จ่ายแล้วได้รายการเดิม ไม่แก้ทับ',
  })
  @ApiCreatedResponse({ standardSchema: transactionSchema })
  @ApiErrors({
    400: 'ข้อมูลไม่ถูกต้อง หรือช่องทางใช้ไม่ได้',
    ...USER_ENDPOINT_ERRORS,
    ...NOT_FOUND,
    409: 'รอบถูกข้ามไปแล้ว หรือเป็นรอบที่ระบบจะลงบัญชีให้เอง',
  })
  pay(
    @CurrentUserId() userId: string,
    @Param('id', { schema: idParamSchema }) id: string,
    @Body({ schema: payOccurrenceInputSchema }) body: PayOccurrenceInput,
  ) {
    return this.occurrences.pay(userId, id, body);
  }

  @Post(':id/skip')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'ข้ามรอบ ไม่ลงบัญชี (OVERDUE หรือ UPCOMING ของ REMIND)' })
  @ApiNoContentResponse()
  @ApiErrors({
    ...INVALID,
    ...USER_ENDPOINT_ERRORS,
    ...NOT_FOUND,
    409: 'รอบจ่ายไปแล้ว หรือเป็นรอบที่ระบบจะลงบัญชีให้เอง',
  })
  skip(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.occurrences.skip(userId, id);
  }

  @Post(':id/not-charged')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: '"ไม่ได้ตัด": ลบรายการที่ระบบลงให้ และเปลี่ยนรอบเป็น SKIPPED (AUTO)' })
  @ApiNoContentResponse()
  @ApiErrors({
    ...INVALID,
    ...USER_ENDPOINT_ERRORS,
    ...NOT_FOUND,
    409: 'รอบยังไม่ได้ลงบัญชี หรือไม่ใช่รายการที่ตัดอัตโนมัติ',
  })
  notCharged(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.occurrences.notCharged(userId, id);
  }
}
