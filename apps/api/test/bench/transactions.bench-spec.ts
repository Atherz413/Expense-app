import { performance } from 'node:perf_hooks';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { addDays } from '@expense/shared';
import { seedDefaultCategories } from '../../prisma/seed/seed';
import { PrismaService } from '../../src/prisma/prisma.service';
import { type Account, signUpUser } from '../support/account';
import { createTestApp } from '../support/app';
import { freezeDate, unfreezeDate } from '../support/clock';
import { truncateAll } from '../support/prisma';

/**
 * NFR-01: หน้ารายการ/ค้นหาตอบภายใน 500 ms (p95) ที่ 10,000 รายการต่อผู้ใช้ / NFR-02: Dashboard ภายใน 1 วินาที
 * ใช้ expense_test และล็อกเดียวกับ DB test (globalSetup) ล้างข้อมูลทั้งก่อนและหลังวัด
 * รัน: pnpm --filter @expense/api bench:db
 */
const ROWS_PER_USER = 10_000;
const RUNS = 40;
const LAST_DAY = '2026-12-21';

let app: NestExpressApplication;
let prisma: PrismaService;
let user: Account;
let snackId: string;
let channelId: string;

beforeAll(async () => {
  freezeDate('2026-12-21T05:00:00Z');
  app = await createTestApp();
  prisma = app.get(PrismaService);
  await truncateAll(prisma);
  await seedDefaultCategories(prisma);
  user = await signUpUser(app);
  const other = await signUpUser(app, 'other@mail.com');
  // ผู้ใช้อีกคนมีข้อมูลเท่ากัน index ต้องแยกข้อมูลของแต่ละคนได้
  for (const account of [user, other]) await seed(account.userId);
  await prisma.$executeRawUnsafe('ANALYZE "Transaction"');
  snackId = (
    await prisma.category.findFirstOrThrow({ where: { userId: user.userId, name: 'ขนม' } })
  ).id;
  channelId = (await prisma.paymentChannel.findFirstOrThrow({ where: { userId: user.userId } })).id;
}, 300_000);

afterAll(async () => {
  await truncateAll(prisma);
  await app.close();
  unfreezeDate();
});

async function seed(userId: string) {
  const categories = await prisma.category.findMany({ where: { userId } });
  const channel = await prisma.paymentChannel.create({ data: { userId, name: 'KBank' } });
  const notes = ['ข้าวมันไก่', 'กาแฟเย็น', 'รถไฟฟ้า BTS', 'Netflix', null, 'ของใช้ในบ้าน'];
  const rows = Array.from({ length: ROWS_PER_USER }, (_, i) => {
    const category = categories[i % categories.length]!;
    return {
      userId,
      type: category.type,
      categoryId: category.id,
      paymentChannelId: i % 3 === 0 ? channel.id : null,
      amount: `${(i % 500) + 1}.${String(i % 100).padStart(2, '0')}`,
      // กระจาย 10,000 รายการใน 2 ปีย้อนหลัง (~14 รายการต่อวัน)
      date: new Date(addDays(LAST_DAY, -(i % 730))),
      note: notes[i % notes.length] ?? null,
    };
  });
  for (let start = 0; start < rows.length; start += 2_000) {
    await prisma.transaction.createMany({ data: rows.slice(start, start + 2_000) });
  }
}

async function p95(path: string): Promise<number> {
  await user.api.get(path).expect(200); // warm up
  const times: number[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    const started = performance.now();
    await user.api.get(path).expect(200);
    times.push(performance.now() - started);
  }
  times.sort((a, b) => a - b);
  return times[Math.ceil(times.length * 0.95) - 1]!;
}

test('history and search stay under 500 ms (p95) at 10,000 transactions', async () => {
  const year = 'from=2026-01-01&to=2026-12-21';
  const paths = [
    '/transactions',
    `/transactions?${year}`,
    `/transactions?${year}&page=180`,
    `/transactions?${year}&type=EXPENSE&categoryIds=${snackId}&channelId=${channelId}`,
    `/transactions?${year}&channelId=none&q=${encodeURIComponent('กาแฟ')}`,
    `/transactions/summary?${year}`,
    `/transactions/summary?${year}&q=${encodeURIComponent('กาแฟ')}`,
  ];
  const results: Record<string, number> = {};
  for (const path of paths) results[path] = Math.round(await p95(path));
  console.log('p95 (ms) — หน้าประวัติ / ค้นหา', results);
  for (const time of Object.values(results)) expect(time).toBeLessThan(500);
});

test('every dashboard widget stays under 1 second', async () => {
  const paths = [
    '/dashboard/summary',
    '/dashboard/categories',
    '/dashboard/recurring',
    '/dashboard/pending-receipts',
    '/dashboard/badges',
    '/transactions?from=2026-12-01&to=2026-12-31&limit=5',
  ];
  const results: Record<string, number> = {};
  for (const path of paths) results[path] = Math.round(await p95(path));
  console.log('p95 (ms) — Dashboard', results);
  for (const time of Object.values(results)) expect(time).toBeLessThan(1_000);
});
