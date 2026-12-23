import { type ApiError, apiErrorSchema } from '@expense/shared';
import { isAxiosError } from 'axios';

export const UNAVAILABLE = 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่';

export type SubmitFailure = { ok: false; message: string; details?: ApiError['details'] };

/** ข้อความจาก api ใช้แสดงได้เลย ส่วน error อื่น (เช่น เน็ตหลุด) ใช้ข้อความกลาง */
export function toSubmitFailure(error: unknown): SubmitFailure {
  const body = isAxiosError(error) ? apiErrorSchema.safeParse(error.response?.data).data : null;
  return body
    ? { ok: false, message: body.message, details: body.details }
    : { ok: false, message: UNAVAILABLE };
}

export const statusOf = (error: unknown) =>
  isAxiosError(error) ? error.response?.status : undefined;

/** 400 = id ใน URL ผิดรูปแบบ */
export const isNotFound = (error: unknown) => [400, 404].includes(statusOf(error) ?? 0);
