import { Logger } from '@nestjs/common';
import type { Env } from '../config/env';

const LINE_VARIABLES = [
  'LINE_CHANNEL_SECRET',
  'LINE_CHANNEL_ACCESS_TOKEN',
  'LINE_BASIC_ID',
] as const;

export type LineSettings = {
  channelSecret: string;
  accessToken: string;
  /** มี @ นำหน้าเสมอ */
  basicId: string;
};

/**
 * env ไม่ครบ = null: api ยังเปิดได้ แค่ผูก LINE และแจ้งเตือนไม่ได้ (spec ข้อ 9)
 * log บอกแค่ชื่อตัวแปรที่ขาด ห้ามมีค่า
 */
export function readLineSettings(
  env: Partial<Pick<Env, (typeof LINE_VARIABLES)[number]>>,
): LineSettings | null {
  const read = (name: (typeof LINE_VARIABLES)[number]) => env[name]?.trim() ?? '';
  const missing = LINE_VARIABLES.filter((name) => !read(name));
  if (missing.length > 0) {
    new Logger('LineClient').warn(`LINE disabled, missing: ${missing.join(', ')}`);
    return null;
  }
  return {
    channelSecret: read('LINE_CHANNEL_SECRET'),
    accessToken: read('LINE_CHANNEL_ACCESS_TOKEN'),
    basicId: `@${read('LINE_BASIC_ID').replace(/^@/, '')}`,
  };
}
