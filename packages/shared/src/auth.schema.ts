import { z } from 'zod';
import { responseIdSchema } from './id.js';
import { hasNoNul } from './text.js';

const PASSWORD_MIN_LENGTH = 6;
const PASSWORD_MAX_BYTES = 72;

/** bcrypt อ่านแค่ 72 byte แรก ส่วนที่เกินจะถูกตัดทิ้งเงียบๆ (อักษรไทยตัวละ 3 byte) */
export function isPasswordWithinHashLimit(password: string): boolean {
  return new TextEncoder().encode(password).length <= PASSWORD_MAX_BYTES;
}

/** ใช้ทั้งตอนสมัครและ login เพื่อให้อีเมลที่เก็บและที่ค้นเป็นรูปแบบเดียวกัน (spec ข้อ 11) */
export const emailSchema = z
  .string('กรุณากรอกอีเมล')
  .trim()
  .toLowerCase()
  .min(1, 'กรุณากรอกอีเมล')
  .pipe(z.email('รูปแบบอีเมลไม่ถูกต้อง').max(254, 'อีเมลยาวเกิน 254 ตัวอักษร'))
  .meta({ example: 'min@example.com' });

export const passwordSchema = z
  .string('กรุณากรอกรหัสผ่าน')
  .min(PASSWORD_MIN_LENGTH, 'รหัสผ่านต้องมีอย่างน้อย 6 ตัว')
  .regex(/[0-9]/, 'รหัสผ่านต้องมีตัวเลขอย่างน้อย 1 ตัว')
  .regex(/[A-Z]/, 'รหัสผ่านต้องมีตัวพิมพ์ใหญ่ A–Z อย่างน้อย 1 ตัว')
  .refine(isPasswordWithinHashLimit, 'รหัสผ่านยาวเกินไป')
  .meta({ example: 'Example1' });

export const signUpSchema = z.object({
  name: z
    .string('กรุณากรอกชื่อ')
    .trim()
    .min(1, 'กรุณากรอกชื่อ')
    .max(50, 'ชื่อยาวเกิน 50 ตัวอักษร')
    .refine(hasNoNul, 'ชื่อมีตัวอักษรที่ใช้ไม่ได้')
    .meta({ example: 'มิน' }),
  email: emailSchema,
  password: passwordSchema,
});
export type SignUpInput = z.infer<typeof signUpSchema>;

/** ไม่ตรวจกฎรหัสผ่านตอน login: รหัสผ่านผิดต้องได้ข้อความเดียวกันเสมอ */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string('กรุณากรอกรหัสผ่าน').min(1, 'กรุณากรอกรหัสผ่าน').meta({ example: 'Example1' }),
});
export type LoginInput = z.infer<typeof loginSchema>;

const EXAMPLE_REFRESH_TOKEN = '<refresh token>';

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1).max(200).meta({ example: EXAMPLE_REFRESH_TOKEN }),
});

export const roleSchema = z.enum(['USER', 'ADMIN']);
export type Role = z.infer<typeof roleSchema>;

export const authUserSchema = z.object({
  id: responseIdSchema,
  name: z.string().meta({ example: 'มิน' }),
  email: z.string().meta({ example: 'min@example.com' }),
  role: roleSchema,
});
export type AuthUser = z.infer<typeof authUserSchema>;

/** ผลของ sign-up, login และ refresh ใช้ระหว่าง api กับ server ของ Next เท่านั้น */
export const authSessionSchema = z.object({
  user: authUserSchema,
  accessToken: z.string().meta({ example: '<access token>' }),
  accessTokenExpiresAt: z.iso.datetime().meta({ example: '2026-12-21T05:45:00.000Z' }),
  refreshToken: z.string().meta({ example: EXAMPLE_REFRESH_TOKEN }),
});
export type AuthSession = z.infer<typeof authSessionSchema>;
