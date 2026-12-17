import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations', seed: 'tsx prisma/seed.ts' },
  // prisma generate ไม่ต้องใช้ database จึงต้องรันได้แม้ยังไม่ตั้ง DATABASE_URL (เช่น ตอน pnpm install)
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
