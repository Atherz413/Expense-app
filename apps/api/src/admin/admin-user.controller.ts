import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AdminUserQuery,
  adminUserQuerySchema,
  adminUserSchema,
  paginatedSchema,
} from '@expense/shared';
import { ADMIN_ENDPOINT_ERRORS, ApiErrors } from '../common/api-docs';
import { Roles } from '../common/auth-decorators';
import { AdminUserService } from './admin-user.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/users')
export class AdminUserController {
  constructor(private readonly users: AdminUserService) {}

  @Get()
  @ApiOperation({ summary: 'รายชื่อผู้ใช้ (รวม ADMIN) ค้นชื่อหรืออีเมล กรองสถานะ แบ่งหน้า' })
  @ApiOkResponse({ standardSchema: paginatedSchema(adminUserSchema) })
  @ApiErrors({ 400: 'ข้อมูลไม่ถูกต้อง', ...ADMIN_ENDPOINT_ERRORS })
  list(@Query({ schema: adminUserQuerySchema }) query: AdminUserQuery) {
    return this.users.list(query);
  }
}
