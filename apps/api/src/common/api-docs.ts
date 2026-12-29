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

/** ลิมิตทั่วไปนับทุก endpoint ยกเว้น webhook ของ LINE และ /health (spec ข้อ 11) */
export const RATE_LIMITED = { 429: 'ส่งคำขอถี่เกินไป' };

/** error ที่ทุก endpoint ของ USER ตอบได้ */
export const USER_ENDPOINT_ERRORS = {
  401: 'ยังไม่ได้เข้าสู่ระบบ หรือบัญชีถูกระงับ',
  403: 'ไม่ใช่บัญชี USER',
  ...RATE_LIMITED,
};

/** error ที่ทุก endpoint ของ ADMIN ตอบได้ */
export const ADMIN_ENDPOINT_ERRORS = {
  401: 'ยังไม่ได้เข้าสู่ระบบ หรือบัญชีถูกระงับ',
  403: 'ไม่ใช่บัญชี ADMIN',
  ...RATE_LIMITED,
};
