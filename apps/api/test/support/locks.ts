import type { PrismaService } from '../../src/prisma/prisma.service';

/** รอจนมีคำสั่งค้างรอ lock ใน DB ใช้พิสูจน์ลำดับของคำขอที่มาพร้อมกัน */
export async function untilSomeoneWaits(prisma: PrismaService): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const [row] = await prisma.$queryRaw<{ waiting: number }[]>`
      SELECT count(*)::int AS waiting FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    if (row && row.waiting > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error('nobody waited for a lock');
}
