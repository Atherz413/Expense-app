import type { PrismaService } from '../../src/prisma/prisma.service';

/**
 * รอจนมีคำสั่งค้างรอ lock ใน DB อย่างน้อย count คำสั่ง ใช้พิสูจน์ลำดับของคำขอที่มาพร้อมกัน
 * คำขอที่ต้องทำงานก่อนถึง lock (เช่น login ตรวจ bcrypt) ต้องรอให้ครบทุกคำสั่ง ไม่งั้นยังไม่ได้ชนกันจริง
 */
export async function untilSomeoneWaits(prisma: PrismaService, count = 1): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const [row] = await prisma.$queryRaw<{ waiting: number }[]>`
      SELECT count(*)::int AS waiting FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    if (row && row.waiting >= count) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`fewer than ${count} commands waited for a lock`);
}
