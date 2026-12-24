import { ConflictException } from '@nestjs/common';

/** หน้าเว็บเก็บรูปและ id เดิมไว้ให้ลองใหม่เมื่อได้ 409 (spec ข้อ 11.1) */
export const uploadInProgress = () => new ConflictException('กำลังอัปโหลดสลิปอีกใบอยู่ รอสักครู่แล้วลองใหม่');
