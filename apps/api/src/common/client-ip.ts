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
  const connectionIp = toClientKey(request.ip ?? '');
  const secret = request.headers[INTERNAL_SECRET_HEADER];
  const clientIp = request.headers[CLIENT_IP_HEADER];
  if (typeof secret !== 'string' || typeof clientIp !== 'string') return connectionIp;
  if (!isSameSecret(secret, internalSecret) || isIP(clientIp) === 0) return connectionIp;
  return toClientKey(clientIp);
}

function isSameSecret(actual: string, expected: string): boolean {
  // timingSafeEqual ต้องการความยาวเท่ากัน จึงเทียบ hash แทน
  const hash = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(actual), hash(expected));
}

/**
 * ผู้ใช้ IPv6 หนึ่งรายมักได้ทั้งช่วง /64 จึงนับทั้งช่วงเป็นคนเดียว ไม่งั้นเปลี่ยนเลขหลบ rate limit ได้
 * ส่วน IPv4 ที่เขียนแบบ IPv6 (::ffff:203.0.113.7) แปลงกลับเป็น IPv4
 */
function toClientKey(ip: string): string {
  if (isIP(ip) !== 6) return ip || 'unknown';
  const groups = expandIpv6(ip);
  const isMappedIpv4 = groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff;
  if (isMappedIpv4) {
    return groups
      .slice(6)
      .flatMap((group) => [group >> 8, group & 0xff])
      .join('.');
  }
  const network = groups.slice(0, 4).map((group) => group.toString(16));
  return `${network.join(':')}::/64`;
}

/** คืน 8 กลุ่มของ IPv6 เป็นตัวเลข */
function expandIpv6(ip: string): number[] {
  // URL แปลงทุกรูปแบบให้เป็นเลขฐาน 16 ล้วน ส่วน %zone ต้องตัดออกก่อน
  const hostname = new URL(`http://[${ip.split('%')[0]}]`).hostname.slice(1, -1);
  const [head = '', tail] = hostname.split('::');
  const parse = (part = '') =>
    part === '' ? [] : part.split(':').map((group) => parseInt(group, 16));
  const start = parse(head);
  const end = parse(tail);
  return [...start, ...Array<number>(8 - start.length - end.length).fill(0), ...end];
}
