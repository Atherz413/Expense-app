import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../common/auth-decorators';

const WAIT_MS = 60_000;

/**
 * ผู้ใช้ที่ส่งรูปจน process ย่อรูปถูก kill หรือพัง ต้องรอ 1 นาที (spec ข้อ 9)
 * ไม่งั้นคนเดียวส่งรูปแบบนี้ซ้ำจนคิวย่อรูปไม่ว่าง / อยู่ใน memory ของ api เครื่องเดียว
 */
@Injectable()
export class UploadCooldown {
  private readonly until = new Map<string, number>();

  start(userId: string): void {
    const now = Date.now();
    for (const [id, until] of this.until) if (until <= now) this.until.delete(id);
    this.until.set(userId, now + WAIT_MS);
  }

  /** เช็คทั้งก่อนอ่านไฟล์ และอีกครั้งก่อนย่อ เพราะคำขอที่ส่งไฟล์อยู่ตอนช่วงรอเริ่มผ่านด่านแรกไปแล้ว */
  assertNotWaiting(userId: string): void {
    if ((this.until.get(userId) ?? 0) > Date.now()) {
      throw new HttpException(
        'รูปก่อนหน้าเปิดไม่ได้ กรุณารอ 1 นาทีแล้วลองใหม่',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}

/** ตรวจก่อนอ่านไฟล์ (guard ทำงานก่อน interceptor ที่อ่านไฟล์) */
@Injectable()
export class UploadCooldownGuard implements CanActivate {
  constructor(private readonly cooldown: UploadCooldown) {}

  canActivate(context: ExecutionContext): boolean {
    const userId = context.switchToHttp().getRequest<AuthenticatedRequest>().user.id;
    this.cooldown.assertNotWaiting(userId);
    return true;
  }
}
