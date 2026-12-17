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
  expect(getClientIp(request(headers as Record<string, string>), SECRET)).toBe('10.0.0.1');
});
