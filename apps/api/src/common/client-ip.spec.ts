import { getClientIp } from './client-ip';

const SECRET = 's'.repeat(32);
const request = (headers: Record<string, string>) => ({ ip: '10.0.0.1', headers });

test('uses the IP sent by Next when the secret matches', () => {
  const headers = { 'x-internal-secret': SECRET, 'x-client-ip': '203.0.113.7' };
  expect(getClientIp(request(headers), SECRET)).toBe('203.0.113.7');
});

test.each([
  ['no secret', { 'x-client-ip': '203.0.113.7' }],
  ['wrong secret', { 'x-internal-secret': 'x'.repeat(32), 'x-client-ip': '203.0.113.7' }],
  ['secret of another length', { 'x-internal-secret': 'x', 'x-client-ip': '203.0.113.7' }],
  ['no client IP', { 'x-internal-secret': SECRET }],
  ['client IP is not an IP', { 'x-internal-secret': SECRET, 'x-client-ip': 'abc' }],
])('falls back to the connection IP: %s', (_name, headers) => {
  expect(getClientIp(request(headers), SECRET)).toBe('10.0.0.1');
});

describe('IPv6', () => {
  const ipOf = (ip: string) => getClientIp({ ip, headers: {} }, SECRET);

  // ผู้ใช้ 1 บ้านได้ IPv6 ทั้งช่วง /64 ถ้านับทีละเลขจะเปลี่ยนเลขหลบ rate limit ได้
  test('addresses in the same /64 count as one client', () => {
    expect(ipOf('2001:db8:1:2::1')).toBe(ipOf('2001:db8:1:2:ffff:ffff:ffff:ffff'));
    expect(ipOf('2001:db8:1:2::1')).not.toBe(ipOf('2001:db8:1:3::1'));
    expect(ipOf('2001:DB8::1')).toBe(ipOf('2001:0db8:0:0::2'));
  });

  test('an IPv4 address written as IPv6 is the same client', () => {
    expect(ipOf('::ffff:203.0.113.7')).toBe('203.0.113.7');
    expect(ipOf('::ffff:cb00:7107')).toBe('203.0.113.7');
  });

  test('applies to the IP sent by Next too', () => {
    const headers = { 'x-internal-secret': SECRET, 'x-client-ip': '2001:db8:1:2::1' };
    expect(getClientIp(request(headers), SECRET)).toBe(ipOf('2001:db8:1:2::9'));
  });
});
