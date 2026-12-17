import { expect, test } from 'vitest';
import { getForwardedClientIp } from './client-ip';

const headers = (value?: string) => new Headers(value ? { 'x-forwarded-for': value } : {});

test('ignores x-forwarded-for when no proxy is trusted', () => {
  expect(getForwardedClientIp(headers('203.0.113.7'), 0)).toBeNull();
});

test('takes the address added by the trusted proxy, not the one the visitor wrote', () => {
  expect(getForwardedClientIp(headers('1.1.1.1, 203.0.113.7'), 1)).toBe('203.0.113.7');
  expect(getForwardedClientIp(headers('1.1.1.1, 203.0.113.7, 10.0.0.2'), 2)).toBe('203.0.113.7');
});

test('returns null when the header is shorter than expected', () => {
  expect(getForwardedClientIp(headers('203.0.113.7'), 2)).toBeNull();
  expect(getForwardedClientIp(headers(), 1)).toBeNull();
});
