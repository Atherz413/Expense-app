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
  Query,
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
  categorySchema,
  categoryUsageSchema,
  type CreateCategoryInput,
  createCategorySchema,
  type DeleteCategoryQuery,
  deleteCategoryQuerySchema,
  type FrequentCategoriesQuery,
  frequentCategoriesQuerySchema,
  type UpdateCategoryInput,
  updateCategorySchema,
} from '@expense/shared';
import { z } from 'zod';
import { ApiErrors, USER_ENDPOINT_ERRORS } from '../common/api-docs';
import { CurrentUserId, Roles } from '../common/auth-decorators';
import { idParamSchema } from '../common/id-param';
import { CategoryService } from './category.service';

const categoryListSchema = z.array(categorySchema);
const NOT_FOUND = { 404: 'ไม่พบหมวดนี้' };
const NAME_TAKEN = { 409: 'มีหมวดชื่อนี้แล้ว' };

@ApiTags('Category')
@ApiBearerAuth()
@Roles('USER')
@Controller('categories')
export class CategoryController {
  constructor(private readonly categories: CategoryService) {}

  @Get()
  @ApiOperation({ summary: 'หมวดทั้งหมดของผู้ใช้ตามลำดับเดิม "ไม่ระบุหมวด" อยู่ท้าย' })
  @ApiOkResponse({ standardSchema: categoryListSchema })
  @ApiErrors(USER_ENDPOINT_ERRORS)
  list(@CurrentUserId() userId: string) {
    return this.categories.list(userId);
  }

  @Get('frequent')
  @ApiOperation({ summary: '5 หมวดที่ใช้บ่อยที่สุดใน 30 วันล่าสุด' })
  @ApiOkResponse({ standardSchema: categoryListSchema })
  @ApiErrors({ 400: 'ข้อมูลไม่ถูกต้อง', ...USER_ENDPOINT_ERRORS })
  listFrequent(
    @CurrentUserId() userId: string,
    @Query({ schema: frequentCategoriesQuerySchema }) { type }: FrequentCategoriesQuery,
  ) {
    return this.categories.listFrequent(userId, type);
  }

  @Post()
  @ApiOperation({ summary: 'เพิ่มหมวด' })
  @ApiCreatedResponse({ standardSchema: categorySchema })
  @ApiErrors({ 400: 'ข้อมูลไม่ถูกต้อง', ...USER_ENDPOINT_ERRORS, ...NAME_TAKEN })
  create(
    @CurrentUserId() userId: string,
    @Body({ schema: createCategorySchema }) body: CreateCategoryInput,
  ) {
    return this.categories.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'แก้ชื่อหรือกลุ่มค่าใช้จ่าย (แก้ประเภทไม่ได้)' })
  @ApiOkResponse({ standardSchema: categorySchema })
  @ApiErrors({
    400: 'ข้อมูลไม่ถูกต้อง หรือเป็น "ไม่ระบุหมวด"',
    ...USER_ENDPOINT_ERRORS,
    ...NOT_FOUND,
    ...NAME_TAKEN,
  })
  update(
    @CurrentUserId() userId: string,
    @Param('id', { schema: idParamSchema }) id: string,
    @Body({ schema: updateCategorySchema }) body: UpdateCategoryInput,
  ) {
    return this.categories.update(userId, id, body);
  }

  @Get(':id/usage')
  @ApiOperation({ summary: 'จำนวนรายการที่จะถูกย้ายถ้าลบหมวดนี้' })
  @ApiOkResponse({ standardSchema: categoryUsageSchema })
  @ApiErrors({ 400: 'ข้อมูลไม่ถูกต้อง', ...USER_ENDPOINT_ERRORS, ...NOT_FOUND })
  getUsage(@CurrentUserId() userId: string, @Param('id', { schema: idParamSchema }) id: string) {
    return this.categories.getUsage(userId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'ย้ายรายการไปหมวดปลายทางแล้วลบหมวด ไม่ส่ง moveToId = "ไม่ระบุหมวด"' })
  @ApiNoContentResponse()
  @ApiErrors({
    400: 'หมวดปลายทางใช้ไม่ได้ หรือเป็น "ไม่ระบุหมวด"',
    ...USER_ENDPOINT_ERRORS,
    ...NOT_FOUND,
  })
  delete(
    @CurrentUserId() userId: string,
    @Param('id', { schema: idParamSchema }) id: string,
    @Query({ schema: deleteCategoryQuerySchema }) { moveToId }: DeleteCategoryQuery,
  ) {
    return this.categories.delete(userId, id, moveToId);
  }
}
