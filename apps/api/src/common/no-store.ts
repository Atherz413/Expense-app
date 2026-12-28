import type { NextFunction, Request, Response } from 'express';

/** ใช้เป็น middleware ซึ่งทำก่อน guard คำตอบที่เป็น error จึงได้ header ด้วย (spec ข้อ 9) */
export function noStore(_request: Request, response: Response, next: NextFunction) {
  response.setHeader('Cache-Control', 'no-store');
  next();
}
