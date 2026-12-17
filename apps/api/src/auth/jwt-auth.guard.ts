import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@expense/shared';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenService } from './access-token.service';
import { IS_PUBLIC } from './decorators';

export type AuthenticatedRequest = Request & { user: { id: string; role: Role } };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = await this.accessTokens.verify(readBearerToken(request));
    // เช็คใน DB ทุก request เพื่อให้บัญชีที่ถูกระงับใช้ต่อไม่ได้ทันที (spec ข้อ 10 Admin)
    const user =
      userId &&
      (await this.prisma.user.findUnique({
        where: { id: userId, status: 'ACTIVE' },
        select: { id: true, role: true },
      }));
    if (!user) throw new UnauthorizedException('กรุณาเข้าสู่ระบบ');

    request.user = user;
    return true;
  }
}

function readBearerToken(request: Request): string {
  const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
  return scheme?.toLowerCase() === 'bearer' && token ? token : '';
}
