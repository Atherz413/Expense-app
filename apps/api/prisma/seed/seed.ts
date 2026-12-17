import { signUpSchema } from '@expense/shared';
import { hashPassword } from '../../src/auth/password';
import type { PrismaClient } from '../../src/generated/prisma/client';
import { DEFAULT_CATEGORIES } from './default-categories';

/**
 * สร้างเฉพาะตอนตารางยังว่าง (นับแถวที่ลบแล้วด้วย)
 * ถ้าเช็คทีละชื่อ หมวดที่ ADMIN เปลี่ยนชื่อหรือลบไปแล้วจะถูกสร้างกลับมา
 */
export async function seedDefaultCategories(prisma: PrismaClient): Promise<void> {
  if ((await prisma.defaultCategory.count()) > 0) return;
  await prisma.defaultCategory.createMany({ data: DEFAULT_CATEGORIES });
}

type AdminSettings = Partial<Record<'name' | 'email' | 'password', string>>;

export async function seedAdmin(prisma: PrismaClient, settings: AdminSettings): Promise<void> {
  const result = signUpSchema.safeParse(settings);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `ADMIN_${issue.path.join('.').toUpperCase()}: ${issue.message}`,
    );
    throw new Error(`Invalid admin settings\n${problems.join('\n')}`);
  }

  const { name, email, password } = result.data;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing?.role === 'USER') {
    throw new Error('ADMIN_EMAIL already belongs to a USER account, choose another email');
  }
  if (existing) return;
  await prisma.user.create({
    data: { name, email, passwordHash: await hashPassword(password), role: 'ADMIN' },
  });
}
