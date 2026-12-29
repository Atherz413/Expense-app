import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../common/auth-decorators';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  /**
   * บอกแค่ว่า api เปิดอยู่ ไม่แตะ DB และไม่บอกข้อมูลภายใน
   * ไม่นับ rate limit เพราะตัวปลุกและการรอ api ตื่นต้องเรียกถี่ได้ (spec ข้อ 11)
   */
  @Get()
  @Public()
  @SkipThrottle({ general: true, auth: true })
  @ApiOperation({ summary: 'เช็คว่า api เปิดอยู่' })
  @ApiOkResponse({
    schema: {
      type: 'object',
      properties: { status: { type: 'string', example: 'ok' } },
      required: ['status'],
    },
  })
  check() {
    return { status: 'ok' };
  }
}
