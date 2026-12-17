import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { AuthSession, AuthUser, LoginInput, SignUpInput } from '@expense/shared';
import { createSignUpCategories } from '../category/sign-up-categories';
import { Prisma, type User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenService } from './access-token.service';
import { hashPassword, verifyPassword } from './password';
import { type IssuedRefreshToken, lockUser, RefreshTokenService } from './refresh-token.service';

const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;
const HTTP_LOCKED = 423;

type SignedIn = IssuedRefreshToken & { user: User };

type LoginResult =
  | ({ status: 'ok' } & SignedIn)
  | { status: 'locked'; until: Date }
  | { status: 'wrong-password' | 'suspended' };

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  async signUp({ name, email, password }: SignUpInput): Promise<AuthSession> {
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw emailTaken();
    }
    const passwordHash = await hashPassword(password);
    const signedIn = await this.prisma
      .$transaction(async (tx) => {
        const user = await tx.user.create({ data: { name, email, passwordHash } });
        await createSignUpCategories(tx, user.id);
        return { user, ...(await this.refreshTokens.startSession(tx, user.id)) };
      })
      .catch((error: unknown) => {
        // สมัครอีเมลเดียวกันพร้อมกัน ผ่านการเช็คด้านบนทั้งคู่ แต่ DB ยอมให้สร้างได้แถวเดียว
        throw isDuplicateUser(error) ? emailTaken() : error;
      });
    return this.toSession(signedIn);
  }

  async login({ email, password }: LoginInput): Promise<AuthSession> {
    const account = await this.prisma.user.findUnique({ where: { email } });
    const passwordMatches = await verifyPassword(password, account?.passwordHash);
    if (!account) throw wrongCredentials();

    const result = await this.recordLogin(account.id, passwordMatches);
    switch (result.status) {
      case 'ok':
        return this.toSession(result);
      case 'locked':
        throw accountLocked(result.until);
      case 'suspended':
        throw new ForbiddenException('บัญชีของคุณถูกระงับ กรุณาติดต่อผู้ดูแลระบบ');
      case 'wrong-password':
        throw wrongCredentials();
    }
  }

  async refresh(token: string): Promise<AuthSession> {
    const rotated = await this.refreshTokens.rotate(token);
    if (!rotated) throw new UnauthorizedException('กรุณาเข้าสู่ระบบใหม่');
    return this.toSession(rotated);
  }

  async logout(token: string): Promise<void> {
    await this.refreshTokens.endSession(token);
  }

  async getUser(userId: string): Promise<AuthUser> {
    return toAuthUser(await this.prisma.user.findUniqueOrThrow({ where: { id: userId } }));
  }

  /**
   * ล็อกแถวก่อนนับ ไม่งั้นเดารหัสผ่านพร้อมกันหลายคำขอจะได้เกิน 5 ครั้ง
   * คืนผลแทนการ throw เพราะ throw ใน transaction จะทำให้ตัวนับที่เพิ่งบันทึกถูก rollback
   */
  private recordLogin(userId: string, passwordMatches: boolean): Promise<LoginResult> {
    return this.prisma.$transaction(async (tx): Promise<LoginResult> => {
      await lockUser(tx, userId);
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      const now = Date.now();
      if (user.lockedUntil && user.lockedUntil.getTime() > now) {
        return { status: 'locked', until: user.lockedUntil };
      }

      if (!passwordMatches) {
        // เคยล็อกแล้วหมดเวลา ต้องเริ่มนับใหม่ ไม่งั้นผิดครั้งเดียวจะล็อกทันที
        const failedLoginCount = (user.lockedUntil ? 0 : user.failedLoginCount) + 1;
        const lockedUntil = failedLoginCount >= MAX_FAILED_LOGINS ? new Date(now + LOCK_MS) : null;
        await tx.user.update({ where: { id: userId }, data: { failedLoginCount, lockedUntil } });
        return lockedUntil
          ? { status: 'locked', until: lockedUntil }
          : { status: 'wrong-password' };
      }

      if (user.status === 'SUSPENDED') return { status: 'suspended' };
      await tx.user.update({
        where: { id: userId },
        data: { failedLoginCount: 0, lockedUntil: null },
      });
      return { status: 'ok', user, ...(await this.refreshTokens.startSession(tx, userId)) };
    });
  }

  private async toSession({ user, refreshToken, sessionId }: SignedIn): Promise<AuthSession> {
    return {
      user: toAuthUser(user),
      ...(await this.accessTokens.issue({ userId: user.id, sessionId })),
      refreshToken,
    };
  }
}

const toAuthUser = ({ id, name, email, role }: User): AuthUser => ({ id, name, email, role });

const wrongCredentials = () => new UnauthorizedException('อีเมลหรือรหัสผ่านไม่ถูกต้อง');

function emailTaken() {
  const message = 'อีเมลนี้ถูกใช้แล้ว';
  return new ConflictException({ message, details: [{ path: 'email', message }] });
}

function accountLocked(until: Date) {
  const seconds = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 1000));
  const left = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return new HttpException(`ล็อกชั่วคราว ลองใหม่ได้ใน ${left} นาที`, HTTP_LOCKED);
}

const isDuplicateUser = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002' &&
  error.meta?.modelName === 'User';
