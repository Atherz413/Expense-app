import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { adminStatsSchema } from '@expense/shared';
import { ADMIN_ENDPOINT_ERRORS, ApiErrors } from '../common/api-docs';
import { Roles } from '../common/auth-decorators';
import { AdminStatsService } from './admin-stats.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/stats')
export class AdminStatsController {
  constructor(private readonly stats: AdminStatsService) {}

  @Get()
  @ApiOperation({ summary: 'สถิติรวมของระบบ (ตัวเลขรวมเท่านั้น ไม่มียอดเงิน) เดือนตามเวลาไทย' })
  @ApiOkResponse({ standardSchema: adminStatsSchema })
  @ApiErrors(ADMIN_ENDPOINT_ERRORS)
  get() {
    return this.stats.get();
  }
}
