import { isPasswordWithinHashLimit } from '@expense/shared';
import { compare, hash } from 'bcrypt';

const COST = 10;

export const hashPassword = (password: string) => hash(password, COST);

/** hash ที่ไม่ตรงกับรหัสผ่านใด ใช้เทียบเมื่อไม่มีบัญชีนี้ */
const unusedHash = hashPassword('no account uses this hash');

/**
 * ไม่มีบัญชีก็ยังเทียบ hash ให้ใช้เวลาเท่ากัน ไม่งั้นวัดเวลาตอบแล้วรู้ได้ว่าอีเมลไหนมีบัญชี
 */
export async function verifyPassword(password: string, passwordHash?: string): Promise<boolean> {
  const matches = await compare(password, passwordHash ?? (await unusedHash));
  return matches && passwordHash !== undefined && isPasswordWithinHashLimit(password);
}
