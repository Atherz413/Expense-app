import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AdminUser, AdminUserQuery, Paginated, UserStatus } from '@expense/shared';
import { escapeLike } from '../common/escape-like';
import { toPage, toSkipTake } from '../common/pagination';
import type { Prisma, User } from '../generated/prisma/client';
import { RefreshTokenService } from '../auth/refresh-token.service';
import { lockUser } from '../prisma/lock-user';
import { PrismaService } from '../prisma/prisma.service';

/**
 * ไม่ดึง hash / token / ตัวนับ login ออกจาก DB ตั้งแต่แรก
 * lineUserId ดึงมาเพื่อคำนวณ lineLinked เท่านั้น toAdminUser ตัดทิ้งก่อนส่งออก
 */
export const ADMIN_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
  lineUserId: true,
} satisfies Prisma.UserSelect;

type AdminUserRow = Pick<User, keyof typeof ADMIN_USER_SELECT>;

@Injectable()
export class AdminUserService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  /** spec ข้อ 10 Admin (v2.46): ค้นชื่อหรืออีเมล + กรองสถานะ เรียงจากสมัครล่าสุด */
  async list({ q, status, ...page }: AdminUserQuery): Promise<Paginated<AdminUser>> {
    const search =
      q === undefined ? undefined : { contains: escapeLike(q), mode: 'insensitive' as const };
    const where: Prisma.UserWhereInput = {
      status,
      ...(search && { OR: [{ name: search }, { email: search }] }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: ADMIN_USER_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...toSkipTake(page),
      }),
      this.prisma.user.count({ where }),
    ]);
    return toPage(rows.map(toAdminUser), total, page.limit);
  }

  /**
   * ล็อกแถว User ก่อน (spec ข้อ 11) login / refresh ที่มาพร้อมกันจึงทำทีละคำสั่ง:
   * มาก่อน → token ที่ได้ถูกลบที่นี่ / มาทีหลัง → อ่านเจอ SUSPENDED
   * กดซ้ำได้ผลเดิม (spec ข้อ 10 Admin v2.46)
   */
  suspend(id: string): Promise<AdminUser> {
    return this.changeStatus(id, 'SUSPENDED');
  }

  /** ไม่คืน token ผู้ใช้ต้อง login ใหม่ / รายการประจำที่ค้างรอ cron ครั้งถัดไป (spec F2) */
  activate(id: string): Promise<AdminUser> {
    return this.changeStatus(id, 'ACTIVE');
  }

  private changeStatus(id: string, status: UserStatus): Promise<AdminUser> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, id);
      const user = await tx.user.findUnique({ where: { id }, select: { role: true } });
      if (!user) throw new NotFoundException('ไม่พบผู้ใช้นี้');
      // ผู้เรียกเป็น ADMIN เสมอ จึงครอบคลุมการระงับตัวเองด้วย
      if (user.role === 'ADMIN') {
        throw new ForbiddenException('ระงับหรือเปิดบัญชีผู้ดูแลระบบไม่ได้');
      }
      const updated = await tx.user.update({
        where: { id },
        data: { status },
        select: ADMIN_USER_SELECT,
      });
      if (status === 'SUSPENDED') await this.refreshTokens.revokeAllSessions(tx, id);
      return toAdminUser(updated);
    });
  }
}

export const toAdminUser = ({ lineUserId, createdAt, ...user }: AdminUserRow): AdminUser => ({
  ...user,
  createdAt: createdAt.toISOString(),
  lineLinked: lineUserId !== null,
});
