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
    const claims = await this.accessTokens.verify(readBearerToken(request));
    // เช็คใน DB ทุก request ด้วย query เดียว บัญชีที่ถูกระงับหรือ logout แล้วใช้ต่อไม่ได้ทันที (spec ข้อ 11)
    const user =
      claims &&
      (await this.prisma.user.findUnique({
        where: {
          id: claims.userId,
          status: 'ACTIVE',
          refreshTokens: { some: { id: claims.sessionId } },
        },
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
