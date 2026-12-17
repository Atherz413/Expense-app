import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { isIP } from 'node:net';
import { CLIENT_IP_HEADER, INTERNAL_SECRET_HEADER } from '@expense/shared';

/**
 * login และ refresh วิ่งผ่าน server ของ Next จึงต้องเชื่อ IP ที่ Next ส่งมา แต่เฉพาะเมื่อ secret ถูก
 * ไม่งั้นใครก็ปลอม IP เพื่อหลบ rate limit ได้
 */
export function getClientIp(
  request: { ip?: string; headers: IncomingHttpHeaders },
  internalSecret: string,
): string {
  const connectionIp = request.ip ?? 'unknown';
  const secret = request.headers[INTERNAL_SECRET_HEADER];
  const clientIp = request.headers[CLIENT_IP_HEADER];
  if (typeof secret !== 'string' || typeof clientIp !== 'string') return connectionIp;
  if (!isSameSecret(secret, internalSecret) || isIP(clientIp) === 0) return connectionIp;
  return clientIp;
}

function isSameSecret(actual: string, expected: string): boolean {
  // timingSafeEqual ต้องการความยาวเท่ากัน จึงเทียบ hash แทน
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(actual), hash(expected));
}
