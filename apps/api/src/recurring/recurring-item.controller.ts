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
  type CreateRecurringItemInput,
  createRecurringItemInputSchema,
  paginatedSchema,
  paginationQuerySchema,
  recurringItemDetailSchema,
  type RecurringItemInput,
  recurringItemInputSchema,
  recurringItemSchema,
} from '@expense/shared';
import type { z } from 'zod';
import { ApiErrors, USER_ENDPOINT_ERRORS } from '../common/api-docs';
import { CurrentUserId, Roles } from '../common/auth-decorators';
import { idParamSchema } from '../common/id-param';
import { RecurringItemService } from './recurring-item.service';

const INVALID = { 400: 'ข้อมูลไม่ถูกต้อง' };
const INVALID_INPUT = { 400: 'ข้อมูลไม่ถูกต้อง หมวดหรือช่องทางใช้ไม่ได้' };
const NOT_FOUND = { 404: 'ไม่พบรายการประจำนี้' };
const NAME_TAKEN = { 409: 'มีรายการประจำชื่อนี้แล้ว' };

@ApiTags('Recurring')
@ApiBearerAuth()
@Roles('USER')
@Controller('recurring-items')
export class RecurringItemController {
  constructor(private readonly items: RecurringItemService) {}

  @Get()
  @ApiOperation({
    summary: 'รายการประจำ แบ่งหน้า มีบิลค้างก่อน แล้วเรียงวันครบกำหนดถัดไปใกล้ไปไกล',
    description:
      'status: มีรอบค้าง = OVERDUE / REMIND ที่ครบกำหนดภายใน 7 วัน = UPCOMING / นอกนั้นเป็นสถานะของรอบที่จบล่าสุด ยังไม่มี = UPCOMING',
  })
  @ApiOkResponse({ standardSchema: paginatedSchema(recurringItemSchema) })
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS })
  list(
    @CurrentUserId() userId: string,
    @Query({ schema: paginationQuerySchema }) query: z.infer<typeof paginationQuerySchema>,
  ) {
    return this.items.list(userId, query);
  }

  @Post()
  @ApiOperation({
    summary: 'เพิ่มรายการประจำพร้อมรอบแรก (AUTO ที่ครบกำหนดวันนี้ลงบัญชีทันที)',
    description:
      'id (ไม่บังคับ) เป็น UUID v7 ที่หน้าเว็บสุ่มตอนเปิดฟอร์ม ส่งซ้ำด้วย id เดิมได้รายการเดิม ไม่สร้างใหม่และไม่แก้ทับ',
  })
  @ApiCreatedResponse({ standardSchema: recurringItemDetailSchema })
  @ApiErrors({
    ...INVALID_INPUT,
    ...USER_ENDPOINT_ERRORS,
    404: 'id นี้เป็นของรายการที่ลบแล้วหรือของผู้ใช้อื่น',
    ...NAME_TAKEN,
  })
  create(
    @CurrentUserId() userId: string,
    @Body({ schema: createRecurringItemInputSchema }) body: CreateRecurringItemInput,
  ) {
    return this.items.create(userId, body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'รายละเอียด รอบที่ยังไม่จบ (เก่าสุดก่อน) และประวัติรอบ (ใหม่ไปเก่า)' })
  @ApiOkResponse({ standardSchema: recurringItemDetailSchema })
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS, ...NOT_FOUND })
  get(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.items.get(userId, id);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'แก้ไขรายการประจำ ส่งครบทุกช่อง',
    description: 'ไม่แก้รายการที่ลงบัญชีไปแล้ว / แก้วันหรือรอบแล้วรอบที่รออยู่คำนวณใหม่จากวันนี้ รอบที่ค้างคงวันเดิม',
  })
  @ApiOkResponse({ standardSchema: recurringItemDetailSchema })
  @ApiErrors({ ...INVALID_INPUT, ...USER_ENDPOINT_ERRORS, ...NOT_FOUND, ...NAME_TAKEN })
  update(
    @CurrentUserId() userId: string,
    @Param('id', { schema: idParamSchema }) id: string,
    @Body({ schema: recurringItemInputSchema }) body: RecurringItemInput,
  ) {
    return this.items.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'ลบรายการประจำและรอบที่ยังไม่จบ รายการที่ลงบัญชีไปแล้วยังอยู่' })
  @ApiNoContentResponse()
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS, ...NOT_FOUND })
  delete(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.items.delete(userId, id);
  }
}
