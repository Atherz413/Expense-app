import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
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
  type PaymentChannelInput,
  paymentChannelInputSchema,
  paymentChannelSchema,
} from '@expense/shared';
import { z } from 'zod';
import { ApiErrors, USER_ENDPOINT_ERRORS } from '../common/api-docs';
import { CurrentUserId, Roles } from '../common/auth-decorators';
import { idParamSchema } from '../common/id-param';
import { PaymentChannelService } from './payment-channel.service';

const INVALID = { 400: 'ข้อมูลไม่ถูกต้อง' };
const NOT_FOUND = { 404: 'ไม่พบช่องทางนี้' };
const NAME_TAKEN = { 409: 'มีช่องทางชื่อนี้แล้ว' };

@ApiTags('PaymentChannel')
@ApiBearerAuth()
@Roles('USER')
@Controller('payment-channels')
export class PaymentChannelController {
  constructor(private readonly channels: PaymentChannelService) {}

  @Get()
  @ApiOperation({ summary: 'ช่องทางจ่ายทั้งหมดของผู้ใช้ ตามลำดับที่สร้าง' })
  @ApiOkResponse({ standardSchema: z.array(paymentChannelSchema) })
  @ApiErrors(USER_ENDPOINT_ERRORS)
  list(@CurrentUserId() userId: string) {
    return this.channels.list(userId);
  }

  @Post()
  @ApiOperation({ summary: 'เพิ่มช่องทางจ่าย' })
  @ApiCreatedResponse({ standardSchema: paymentChannelSchema })
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS, ...NAME_TAKEN })
  create(
    @CurrentUserId() userId: string,
    @Body({ schema: paymentChannelInputSchema }) body: PaymentChannelInput,
  ) {
    return this.channels.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'แก้ชื่อช่องทางจ่าย' })
  @ApiOkResponse({ standardSchema: paymentChannelSchema })
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS, ...NOT_FOUND, ...NAME_TAKEN })
  update(
    @CurrentUserId() userId: string,
    @Param('id', { schema: idParamSchema }) id: string,
    @Body({ schema: paymentChannelInputSchema }) body: PaymentChannelInput,
  ) {
    return this.channels.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'ลบช่องทางจ่าย รายการเดิมเปลี่ยนเป็นไม่ระบุช่องทาง' })
  @ApiNoContentResponse()
  @ApiErrors({ ...INVALID, ...USER_ENDPOINT_ERRORS, ...NOT_FOUND })
  delete(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.channels.delete(userId, id);
  }
}
