import { Logger } from '@nestjs/common';
import type { Env } from '../config/env';

const R2_VARIABLES = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
] as const;

/** เวลารวม retry ทุกครั้ง ผู้ใช้รออยู่ (spec ข้อ 9) */
const TIMEOUT_MS = 15_000;

export type R2Settings = {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  timeoutMs: number;
};

/**
 * env ไม่ครบ = null: api ยังเปิดได้ แค่อัปโหลดและดูรูปไม่ได้ (spec ข้อ 9)
 * log บอกแค่ชื่อตัวแปรที่ขาด ห้ามมีค่า
 */
export function readR2Settings(env: Partial<Pick<Env, (typeof R2_VARIABLES)[number]>>) {
  const read = (name: (typeof R2_VARIABLES)[number]) => env[name]?.trim() ?? '';
  const missing = R2_VARIABLES.filter((name) => !read(name));
  if (missing.length > 0) {
    new Logger('ReceiptStorage').warn(`R2 storage disabled, missing: ${missing.join(', ')}`);
    return null;
  }
  return {
    endpoint: `https://${read('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`,
    accessKeyId: read('R2_ACCESS_KEY_ID'),
    secretAccessKey: read('R2_SECRET_ACCESS_KEY'),
    bucket: read('R2_BUCKET'),
    timeoutMs: TIMEOUT_MS,
  } satisfies R2Settings;
}
