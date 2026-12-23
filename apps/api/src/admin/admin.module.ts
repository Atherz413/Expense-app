import { Module } from '@nestjs/common';
import { DefaultCategoryController } from './default-category.controller';
import { DefaultCategoryService } from './default-category.service';

/** ทุก controller ในนี้อยู่ใต้ /admin และติด @Roles('ADMIN') ที่ระดับ class (spec ข้อ 4, 10 Admin) */
@Module({
  controllers: [DefaultCategoryController],
  providers: [DefaultCategoryService],
})
export class AdminModule {}
