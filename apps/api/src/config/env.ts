import { z } from 'zod';

const secretSchema = z.string().min(32);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    WEB_ORIGIN: z.url({ protocol: /^https?$/ }),
    /**
     * จำนวน proxy ที่อยู่หน้า api เช่น load balancer ของ host = 1
     * ตั้งมากเกินจริงจะทำให้ปลอม IP ผ่าน X-Forwarded-For ได้ จึงเริ่มที่ 0
     */
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    /** ใช้เซ็น access token */
    JWT_ACCESS_SECRET: secretSchema,
    /** ใช้คำนวณ refresh token ใบถัดไป */
    REFRESH_TOKEN_SECRET: secretSchema,
    /** รู้กันแค่ api กับ server ของ Next ใช้ยืนยันว่า header IP ของผู้ใช้มาจาก Next จริง */
    INTERNAL_API_SECRET: secretSchema,
    /** Cloudflare R2 เก็บรูปสลิป ไม่ครบก็เปิด api ได้ แค่อัปโหลดสลิปไม่ได้ (spec ข้อ 9) */
    R2_ACCOUNT_ID: z.string().optional(),
    R2_ACCESS_KEY_ID: z.string().optional(),
    R2_SECRET_ACCESS_KEY: z.string().optional(),
    R2_BUCKET: z.string().optional(),
    /** Claude อ่านสลิป ไม่มีก็เปิด api ได้ แค่ทุกสลิปเป็น FAILED แล้วกรอกเอง (spec ข้อ 9) */
    ANTHROPIC_API_KEY: z.string().optional(),
    /** LINE Messaging API ไม่ครบก็เปิด api ได้ แค่ผูก LINE และแจ้งเตือนไม่ได้ (spec ข้อ 9) */
    LINE_CHANNEL_SECRET: z.string().optional(),
    LINE_CHANNEL_ACCESS_TOKEN: z.string().optional(),
    LINE_BASIC_ID: z.string().optional(),
    /** จำนวนสลิปที่อัปโหลดได้ต่อผู้ใช้ต่อวัน (spec ข้อ 10 F1) */
    RECEIPT_DAILY_LIMIT: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.coerce.number().int().min(1).default(50),
    ),
  })
  .refine((env) => env.REFRESH_TOKEN_SECRET !== env.JWT_ACCESS_SECRET, {
    path: ['REFRESH_TOKEN_SECRET'],
    error: 'must differ from JWT_ACCESS_SECRET',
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
