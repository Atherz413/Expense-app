import { z } from 'zod';

const serverEnvSchema = z.object({
  /** ที่อยู่ของ api เมื่อเรียกจาก server ของ Next */
  API_URL: z.url({ protocol: /^https?$/ }),
  /** ค่าเดียวกับ INTERNAL_API_SECRET ของ apps/api */
  INTERNAL_API_SECRET: z.string().min(32),
  /** ใช้เข้ารหัส cookie ของ session */
  AUTH_SECRET: z.string().min(32),
  /** จำนวน proxy ที่อยู่หน้า Next ดูคำอธิบายใน .env.example */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
});

/** อ่านตอนใช้งานจริง ไม่อ่านตอน import เพราะ next build ไม่ต้องมี secret */
export function getServerEnv() {
  const result = serverEnvSchema.safeParse(process.env);
  if (!result.success) {
    const names = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment variables\n${names.join('\n')}`);
  }
  return result.data;
}
