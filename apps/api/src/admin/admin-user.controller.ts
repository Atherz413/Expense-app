import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AdminUserQuery,
  adminUserQuerySchema,
  adminUserSchema,
  paginatedSchema,
} from '@expense/shared';
import { ADMIN_ENDPOINT_ERRORS, ApiErrors } from '../common/api-docs';
import { Roles } from '../common/auth-decorators';
import { idParamSchema } from '../common/id-param';
import { AdminUserService } from './admin-user.service';

const NOT_FOUND = { 404: 'ไม่พบผู้ใช้นี้' };
/** 403 นี้รวมกับ "ไม่ใช่บัญชี ADMIN" ใน Swagger */
const CANNOT_TOUCH_ADMIN = {
  403: 'ไม่ใช่บัญชี ADMIN หรือเป้าหมายเป็น ADMIN (รวมตัวเอง)',
};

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

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'ระงับบัญชี USER: ลบ refresh token ทุกแถว คำขอถัดไปได้ 401 (กดซ้ำได้ผลเดิม)',
  })
  @ApiOkResponse({ standardSchema: adminUserSchema })
  @ApiErrors({
    400: 'id ไม่ถูกต้อง',
    ...ADMIN_ENDPOINT_ERRORS,
    ...CANNOT_TOUCH_ADMIN,
    ...NOT_FOUND,
  })
  suspend(@Param('id', { schema: idParamSchema }) id: string) {
    return this.users.suspend(id);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'เปิดบัญชีคืน ผู้ใช้ต้อง login ใหม่ (กดซ้ำได้ผลเดิม)' })
  @ApiOkResponse({ standardSchema: adminUserSchema })
  @ApiErrors({
    400: 'id ไม่ถูกต้อง',
    ...ADMIN_ENDPOINT_ERRORS,
    ...CANNOT_TOUCH_ADMIN,
    ...NOT_FOUND,
  })
  activate(@Param('id', { schema: idParamSchema }) id: string) {
    return this.users.activate(id);
  }
}
