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
  type CreateCategoryInput,
  createCategorySchema,
  defaultCategorySchema,
  type UpdateCategoryInput,
  updateCategorySchema,
} from '@expense/shared';
import { z } from 'zod';
import { ADMIN_ENDPOINT_ERRORS, ApiErrors } from '../common/api-docs';
import { Roles } from '../common/auth-decorators';
import { idParamSchema } from '../common/id-param';
import { DefaultCategoryService } from './default-category.service';

const NOT_FOUND = { 404: 'ไม่พบหมวดตั้งต้นนี้' };
const NAME_TAKEN = {
  409: 'มีหมวดตั้งต้นชื่อนี้แล้ว หรือเป็นชื่อหมวดระบบ "ไม่ระบุหมวด" ที่ผู้ใช้ทุกคนมีอยู่แล้ว',
};

@ApiTags('Admin')
@ApiBearerAuth()
@Roles('ADMIN')
@Controller('admin/default-categories')
export class DefaultCategoryController {
  constructor(private readonly defaults: DefaultCategoryService) {}

  @Get()
  @ApiOperation({ summary: 'หมวดตั้งต้นที่ยังไม่ลบ ตามลำดับเดิม (ไม่แบ่งหน้า)' })
  @ApiOkResponse({ standardSchema: z.array(defaultCategorySchema) })
  @ApiErrors(ADMIN_ENDPOINT_ERRORS)
  list() {
    return this.defaults.list();
  }

  @Post()
  @ApiOperation({ summary: 'เพิ่มหมวดตั้งต้น มีผลกับผู้ใช้ที่สมัครใหม่เท่านั้น' })
  @ApiCreatedResponse({ standardSchema: defaultCategorySchema })
  @ApiErrors({ 400: 'ข้อมูลไม่ถูกต้อง', ...ADMIN_ENDPOINT_ERRORS, ...NAME_TAKEN })
  create(@Body({ schema: createCategorySchema }) body: CreateCategoryInput) {
    return this.defaults.create(body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'แก้ชื่อหรือกลุ่มค่าใช้จ่าย (แก้ประเภทไม่ได้)' })
  @ApiOkResponse({ standardSchema: defaultCategorySchema })
  @ApiErrors({
    400: 'ข้อมูลไม่ถูกต้อง หรือส่งกลุ่มค่าใช้จ่ายให้หมวดรายรับ',
    ...ADMIN_ENDPOINT_ERRORS,
    ...NOT_FOUND,
    ...NAME_TAKEN,
  })
  update(
    @Param('id', { schema: idParamSchema }) id: string,
    @Body({ schema: updateCategorySchema }) body: UpdateCategoryInput,
  ) {
    return this.defaults.update(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'ลบหมวดตั้งต้น (soft delete) หมวดของผู้ใช้เดิมไม่เปลี่ยน' })
  @ApiNoContentResponse()
  @ApiErrors({ 400: 'id ไม่ถูกต้อง', ...ADMIN_ENDPOINT_ERRORS, ...NOT_FOUND })
  remove(@Param('id', { schema: idParamSchema }) id: string) {
    return this.defaults.remove(id);
  }
}
