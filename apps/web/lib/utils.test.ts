import { expect, test } from 'vitest';
import { cn } from './utils';
test('custom text sizes do not replace colors', () => {
  expect(cn('text-title text-ink-secondary')).toBe('text-title text-ink-secondary');
  expect(cn('text-sm', 'text-title')).toBe('text-title');
});
