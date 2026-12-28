import { Controller, Delete, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { lineLinkSchema } from '@expense/shared';
import { ApiErrors, USER_ENDPOINT_ERRORS } from '../common/api-docs';
import { CurrentUserId, Roles } from '../common/auth-decorators';
import { LineLinkService } from './line-link.service';

@ApiTags('LINE')
@ApiBearerAuth()
@Roles('USER')
@Controller('line')
export class LineLinkController {
  constructor(private readonly links: LineLinkService) {}

  @Get('link')
  @ApiOperation({ summary: 'สถานะการผูก LINE และรหัสที่ยังใช้ได้' })
  @ApiOkResponse({ standardSchema: lineLinkSchema })
  @ApiErrors(USER_ENDPOINT_ERRORS)
  get(@CurrentUserId() userId: string) {
    return this.links.get(userId);
  }

  @Post('link-code')
  @ApiOperation({ summary: 'ขอรหัส 6 หลัก อายุ 10 นาที ใช้ได้ครั้งเดียว รหัสเดิมใช้ไม่ได้ทันที' })
  @ApiCreatedResponse({ standardSchema: lineLinkSchema })
  @ApiErrors({
    ...USER_ENDPOINT_ERRORS,
    409: 'ผูก LINE อยู่แล้ว',
    503: 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า LINE',
  })
  requestCode(@CurrentUserId() userId: string) {
    return this.links.requestCode(userId);
  }

  @Delete('link')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'ยกเลิกการผูก ทำซ้ำได้ผลเดิม' })
  @ApiNoContentResponse()
  @ApiErrors(USER_ENDPOINT_ERRORS)
  unlink(@CurrentUserId() userId: string) {
    return this.links.unlink(userId);
  }
}
