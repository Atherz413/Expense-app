import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { apiErrorSchema } from '@expense/shared';

/** error ที่ endpoint ตอบได้ เช่น ApiErrors({ 409: 'อีเมลนี้ถูกใช้แล้ว' }) */
export const ApiErrors = (errors: Record<number, string>) =>
  applyDecorators(
    ...Object.entries(errors).map(([status, description]) =>
      ApiResponse({ status: Number(status), description, standardSchema: apiErrorSchema }),
    ),
  );
