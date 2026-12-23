import { Injectable } from '@nestjs/common';
import type { AdminUser, AdminUserQuery, Paginated } from '@expense/shared';
import { escapeLike } from '../common/escape-like';
import { toPage, toSkipTake } from '../common/pagination';
import type { Prisma, User } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** ดึงเฉพาะ field ที่ ADMIN เห็นได้ ไม่ดึง hash / token / lineUserId ออกจาก DB ตั้งแต่แรก */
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
  constructor(private readonly prisma: PrismaService) {}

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
}

export const toAdminUser = ({ lineUserId, createdAt, ...user }: AdminUserRow): AdminUser => ({
  ...user,
  createdAt: createdAt.toISOString(),
  lineLinked: lineUserId !== null,
});
