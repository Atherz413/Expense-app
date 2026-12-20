import { expect, test } from 'vitest';
import { getReturnPath } from './return-path';

test('goes back to a known page', () => {
  expect(getReturnPath('history')).toBe('/history');
});

test.each([undefined, '', 'https://evil.example', '//evil.example', 'toString', ['history', 'x']])(
  '%j goes to Home',
  (from) => {
    expect(getReturnPath(from)).toBe('/home');
  },
);
