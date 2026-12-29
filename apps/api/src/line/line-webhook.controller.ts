import {
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  type RawBodyRequest,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBody, ApiHeader, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ApiErrors } from '../common/api-docs';
import { Public } from '../common/auth-decorators';
import { LineClient } from './line-client';
import { LineWebhookService } from './line-webhook.service';

@ApiTags('LINE')
@Controller('line/webhook')
export class LineWebhookController {
  constructor(
    private readonly line: LineClient,
    private readonly webhook: LineWebhookService,
  ) {}

  /** ไม่นับ rate limit: LINE ส่งของผู้ใช้ทุกคนมาจาก IP ไม่กี่ตัว ใช้ลายเซ็นกันแทน (spec ข้อ 11) */
  @Post()
  @Public()
  @SkipThrottle({ general: true, auth: true })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'รับ event จาก LINE Platform เท่านั้น',
    description: 'ตรวจ X-Line-Signature ทุกคำขอ รับรหัสผูกบัญชีจากแชทส่วนตัว และการบล็อก OA',
  })
  @ApiHeader({
    name: 'x-line-signature',
    description: 'HMAC-SHA256 ของ body ด้วย channel secret (base64) LINE เป็นคนใส่',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { events: { type: 'array', items: { type: 'object' } } },
      // ปุ่ม Verify ใน LINE Developers Console ส่งมาแบบนี้
      example: { events: [] },
    },
  })
  @ApiOkResponse({ description: 'รับแล้ว ไม่มี body (LINE ดูแค่สถานะ)' })
  @ApiErrors({ 401: 'ลายเซ็นไม่ถูกต้อง หรือเซิร์ฟเวอร์ยังไม่ได้ตั้งค่า LINE' })
  async receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-line-signature') signature?: string,
  ): Promise<void> {
    if (!this.line.isSignedByLine(request.rawBody, signature)) {
      throw new UnauthorizedException('ลายเซ็นไม่ถูกต้อง');
    }
    const { events } = (request.body ?? {}) as { events?: unknown };
    if (Array.isArray(events)) await this.webhook.handle(events);
  }
}
