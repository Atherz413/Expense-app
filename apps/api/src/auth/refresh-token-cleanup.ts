import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { APP_TIME_ZONE } from '@expense/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class RefreshTokenCleanup {
  constructor(private readonly prisma: PrismaService) {}

  /** ทุก refresh ทิ้งแถวที่ถูกหมุนไว้ 1 แถว ต้องเก็บจนหมดอายุเพื่อจับการใช้ซ้ำ แล้วค่อยลบ */
  @Cron('5 0 * * *', { timeZone: APP_TIME_ZONE })
  async deleteExpired(): Promise<void> {
    await this.prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  }
}
