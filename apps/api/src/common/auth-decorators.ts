import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@expense/shared';
import type { Request } from 'express';

/** request ที่ผ่าน JwtAuthGuard แล้ว */
export type AuthenticatedRequest = Request & { user: { id: string; role: Role } };

export const IS_PUBLIC = 'auth:isPublic';
export const ROLES = 'auth:roles';

/** endpoint ที่ไม่ต้อง login ถ้าไม่ใส่ ทุก endpoint ต้องมี access token */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** role อื่นนอกจากนี้ได้ 403 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const CurrentUserId = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user.id,
);
