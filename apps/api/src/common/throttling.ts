import { type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  minutes,
  ThrottlerException,
  ThrottlerGuard,
  type ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import type { Request } from 'express';
import type { Env } from '../config/env';
import { getClientIp } from './client-ip';

const IS_AUTH_ROUTE = 'throttling:isAuthRoute';

/** login + sign-up: นับรวมกัน 10 ครั้ง/นาที/IP (เพิ่มจากลิมิตทั่วไป) */
export const AuthThrottle = () => SetMetadata(IS_AUTH_ROUTE, true);

const reflector = new Reflector();

/** spec ข้อ 11 Rate limit */
export const throttlerOptions: ThrottlerModuleOptions = [
  { name: 'general', ttl: minutes(1), limit: 100 },
  {
    name: 'auth',
    ttl: minutes(1),
    limit: 10,
    skipIf: (context) => !reflector.get<boolean>(IS_AUTH_ROUTE, context.getHandler()),
  },
];

@Injectable()
export class ClientIpThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly config: ConfigService<Env, true>,
  ) {
    super(options, storage, reflector);
  }

  protected override getTracker(request: Request): Promise<string> {
    const secret = this.config.get('INTERNAL_API_SECRET', { infer: true });
    return Promise.resolve(getClientIp(request, secret));
  }

  /** ค่าเริ่มต้นของ library แยกนับทีละ endpoint แต่ spec ให้นับรวมทุก endpoint ต่อ IP */
  protected override generateKey(_context: ExecutionContext, tracker: string, name: string) {
    return `${name}:${tracker}`;
  }

  protected override throwThrottlingException(): Promise<void> {
    throw new ThrottlerException('ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่');
  }
}
