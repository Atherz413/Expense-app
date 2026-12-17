import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

const LIFETIME_SECONDS = 15 * 60;

@Injectable()
export class AccessTokenService {
  constructor(private readonly jwt: JwtService) {}

  async issue(userId: string) {
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresAt = issuedAt + LIFETIME_SECONDS;
    const accessToken = await this.jwt.signAsync({ sub: userId, iat: issuedAt, exp: expiresAt });
    return { accessToken, accessTokenExpiresAt: new Date(expiresAt * 1000).toISOString() };
  }

  /** คืน id ของผู้ใช้ หรือ null ถ้า token ใช้ไม่ได้ */
  async verify(token: string): Promise<string | null> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: unknown }>(token);
      return typeof payload.sub === 'string' ? payload.sub : null;
    } catch {
      return null;
    }
  }
}
