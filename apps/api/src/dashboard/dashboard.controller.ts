import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  categoryBreakdownSchema,
  homeBadgesSchema,
  type MonthQuery,
  monthQuerySchema,
  monthSummarySchema,
  pendingReceiptsSchema,
  recurringOverviewSchema,
} from '@expense/shared';
import { ApiErrors, USER_ENDPOINT_ERRORS } from '../common/api-docs';
import { CurrentUserId, Roles } from '../common/auth-decorators';
import { DashboardService } from './dashboard.service';

const INVALID_MONTH = { 400: 'เดือนไม่ถูกต้อง (รูปแบบ YYYY-MM)' };
const MONTH_RULE = 'month = "YYYY-MM" ไม่ส่ง = เดือนปัจจุบัน (เวลาไทย)';

/** แต่ละ widget มี endpoint ของตัวเอง พังตัวเดียวไม่ลากตัวอื่น (session-guide 6.5 #2) */
@ApiTags('Dashboard')
@ApiBearerAuth()
@Roles('USER')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  @ApiOperation({
    summary: 'Widget A + หลอดบน Home: รายรับ รายจ่าย คงเหลือ และรายจ่ายคงที่ / ผันแปรของเดือน',
    description: MONTH_RULE,
  })
  @ApiOkResponse({ standardSchema: monthSummarySchema })
  @ApiErrors({ ...INVALID_MONTH, ...USER_ENDPOINT_ERRORS })
  summary(
    @CurrentUserId() userId: string,
    @Query({ schema: monthQuerySchema }) { month }: MonthQuery,
  ) {
    return this.dashboard.summary(userId, month);
  }

  @Get('categories')
  @ApiOperation({
    summary: 'Widget B: รายจ่าย 5 หมวดที่มากที่สุดของเดือน + ยอดรวมหมวดที่เหลือ',
    description: MONTH_RULE,
  })
  @ApiOkResponse({ standardSchema: categoryBreakdownSchema })
  @ApiErrors({ ...INVALID_MONTH, ...USER_ENDPOINT_ERRORS })
  categories(
    @CurrentUserId() userId: string,
    @Query({ schema: monthQuerySchema }) { month }: MonthQuery,
  ) {
    return this.dashboard.categories(userId, month);
  }

  @Get('recurring')
  @ApiOperation({
    summary: 'Widget C: รอบรายการประจำที่เลยกำหนด / ครบกำหนดใน 7 วัน / ระบบลงให้ใน 7 วัน',
    description: 'สถานะปัจจุบันเสมอ ไม่ขึ้นกับเดือน แต่ละกลุ่มสูงสุด 5 รายการ + total',
  })
  @ApiOkResponse({ standardSchema: recurringOverviewSchema })
  @ApiErrors(USER_ENDPOINT_ERRORS)
  recurring(@CurrentUserId() userId: string) {
    return this.dashboard.recurring(userId);
  }

  @Get('pending-receipts')
  @ApiOperation({ summary: 'Widget D: สลิปที่อ่านแล้วรอยืนยันหรืออ่านไม่สำเร็จ สูงสุด 5 ใบ + total' })
  @ApiOkResponse({ standardSchema: pendingReceiptsSchema })
  @ApiErrors(USER_ENDPOINT_ERRORS)
  pendingReceipts(@CurrentUserId() userId: string) {
    return this.dashboard.pendingReceipts(userId);
  }

  @Get('badges')
  @ApiOperation({ summary: 'ตัวเลข badge บน Home: รอบที่เลยกำหนด และสลิปที่ต้องจัดการ' })
  @ApiOkResponse({ standardSchema: homeBadgesSchema })
  @ApiErrors(USER_ENDPOINT_ERRORS)
  badges(@CurrentUserId() userId: string) {
    return this.dashboard.badges(userId);
  }
}
