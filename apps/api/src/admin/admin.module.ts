import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminStatsController } from './admin-stats.controller';
import { AdminStatsService } from './admin-stats.service';
import { AdminUserController } from './admin-user.controller';
import { AdminUserService } from './admin-user.service';
import { DefaultCategoryController } from './default-category.controller';
import { DefaultCategoryService } from './default-category.service';

/** ทุก controller ในนี้อยู่ใต้ /admin และติด @Roles('ADMIN') ที่ระดับ class (spec ข้อ 4, 10 Admin) */
@Module({
  imports: [AuthModule],
  controllers: [DefaultCategoryController, AdminUserController, AdminStatsController],
  providers: [DefaultCategoryService, AdminUserService, AdminStatsService],
})
export class AdminModule {}
