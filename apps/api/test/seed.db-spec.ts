import { compare } from 'bcrypt';
import { seedAdmin, seedDefaultCategories } from '../prisma/seed/seed';
import type { PrismaClient } from '../src/generated/prisma/client';
import { createTestPrisma, truncateAll } from './support/prisma';

const admin = { name: 'Admin', email: 'admin@mail.com', password: 'Secret1' };

let prisma: PrismaClient;
beforeAll(() => {
  prisma = createTestPrisma();
});
afterAll(() => prisma.$disconnect());
beforeEach(() => truncateAll(prisma));

describe('default categories', () => {
  test('creates the 20 categories of spec section 8 in order', async () => {
    await seedDefaultCategories(prisma);
    const rows = await prisma.defaultCategory.findMany({ orderBy: { sortOrder: 'asc' } });
    const names = (type: string, costType: string | null) =>
      rows.filter((row) => row.type === type && row.costType === costType).map((row) => row.name);
    expect(names('EXPENSE', 'FIXED')).toEqual([
      'ที่พัก',
      'ค่าน้ำค่าไฟ',
      'อินเทอร์เน็ต & โทรศัพท์',
      'Subscription',
    ]);
    expect(names('EXPENSE', 'FLEXIBLE')).toEqual([
      'มื้อหลัก',
      'ขนม',
      'เครื่องดื่ม',
      'เดินทาง',
      'ช้อปปิ้ง',
      'ของใช้',
      'ซ่อมแซม',
      'สุขภาพ',
      'บันเทิง',
      'ของขวัญ & ทำบุญ',
      'อื่นๆ',
    ]);
    expect(names('INCOME', null)).toEqual([
      'เงินเดือน',
      'โบนัส',
      'รายได้เสริม',
      'เงินคืน / ได้รับโอน',
      'อื่นๆ',
    ]);
    expect(rows).toHaveLength(20);
  });

  test('running again keeps what the admin renamed or deleted', async () => {
    await seedDefaultCategories(prisma);
    const find = (name: string) => prisma.defaultCategory.findFirstOrThrow({ where: { name } });
    const { id: renamed } = await find('ขนม');
    const { id: deleted } = await find('ซ่อมแซม');
    await prisma.defaultCategory.update({ where: { id: renamed }, data: { name: 'ของว่าง' } });
    await prisma.defaultCategory.update({
      where: { id: deleted },
      data: { deletedAt: new Date() },
    });
    const before = await prisma.defaultCategory.findMany({ orderBy: { id: 'asc' } });

    await seedDefaultCategories(prisma);
    expect(await prisma.defaultCategory.findMany({ orderBy: { id: 'asc' } })).toEqual(before);
  });
});

describe('admin', () => {
  test('creates an active ADMIN with a hashed password', async () => {
    await seedAdmin(prisma, { ...admin, email: ' Admin@Mail.com ' });
    const user = await prisma.user.findUniqueOrThrow({ where: { email: admin.email } });
    expect(user).toMatchObject({ role: 'ADMIN', status: 'ACTIVE' });
    expect(await compare(admin.password, user.passwordHash)).toBe(true);
  });

  test('running again does not change the existing admin', async () => {
    await seedAdmin(prisma, admin);
    const before = await prisma.user.findMany();
    await seedAdmin(prisma, { ...admin, name: 'New', password: 'Another1' });
    expect(await prisma.user.findMany()).toEqual(before);
  });

  test('refuses to turn an existing USER into an ADMIN', async () => {
    const data = { email: admin.email, name: 'User', passwordHash: 'x' };
    await prisma.user.create({ data });
    await expect(seedAdmin(prisma, admin)).rejects.toThrow(/USER/);
  });

  test('names the setting that is missing or invalid, without its value', async () => {
    await expect(seedAdmin(prisma, { ...admin, email: undefined })).rejects.toThrow(/ADMIN_EMAIL/);
    const weak = seedAdmin(prisma, { ...admin, password: 'weakpw' });
    await expect(weak).rejects.toThrow(/ADMIN_PASSWORD/);
    await expect(weak).rejects.not.toThrow(/weakpw/);
  });
});
