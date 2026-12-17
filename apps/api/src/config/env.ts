import { z } from 'zod';

const secretSchema = z.string().min(32);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }),
  /** ใช้เซ็น access token */
  JWT_ACCESS_SECRET: secretSchema,
  /** รู้กันแค่ api กับ server ของ Next ใช้ยืนยันว่า header IP ของผู้ใช้มาจาก Next จริง */
  INTERNAL_API_SECRET: secretSchema,
});

export type Env = z.infer<typeof envSchema>;

/** ให้ api หยุดตั้งแต่ตอนเปิดถ้า env ไม่ครบ ข้อความบอกแค่ชื่อตัวแปร ไม่พิมพ์ค่า เพราะอาจเป็น secret */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.')}: ${issue.message}`,
    );
    throw new Error(`Invalid environment variables\n${problems.join('\n')}`);
  }
  return result.data;
}
