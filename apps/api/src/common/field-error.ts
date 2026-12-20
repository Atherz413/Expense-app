import { HttpException } from '@nestjs/common';

/** error ของช่องใดช่องหนึ่ง หน้าเว็บแสดงใต้ช่องนั้น (spec ข้อ 11) */
export const fieldError = (status: 400 | 409, path: string, message: string) =>
  new HttpException({ message, details: [{ path, message }] }, status);
