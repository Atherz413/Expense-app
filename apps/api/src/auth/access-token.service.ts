import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

const LIFETIME_SECONDS = 15 * 60;

/** sessionId คือ id ของแถวแรกใน RefreshToken ของ login นั้น */
export type AccessTokenClaims = { userId: string; sessionId: string };

@Injectable()
export class AccessTokenService {
  constructor(private readonly jwt: JwtService) {}

  async issue({ userId, sessionId }: AccessTokenClaims) {
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = issuedAt + LIFETIME_SECONDS;
    const accessToken = await this.jwt.signAsync({
      sub: userId,
      sid: sessionId,
      iat: issuedAt,
      exp: expiresAt,
    });
    return { accessToken, accessTokenExpiresAt: new Date(expiresAt * 1000).toISOString() };
  }

  /** คืน null ถ้า token ใช้ไม่ได้ */
  async verify(token: string): Promise<AccessTokenClaims | null> {
    try {
      const { sub, sid } = await this.jwt.verifyAsync<{ sub?: unknown; sid?: unknown }>(token);
      if (typeof sub !== 'string' || typeof sid !== 'string') return null;
      return { userId: sub, sessionId: sid };
    } catch {
      return null;
    }
  }
}
