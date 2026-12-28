import { describe, expect, test } from 'vitest';
import { toReturnPath } from './next-path';

const ITEM = '/recurring/0193d7a0-0000-7000-8000-000000000001';

describe('toReturnPath', () => {
  test('keeps the page of one recurring item', () => {
    expect(toReturnPath(ITEM)).toBe(ITEM);
  });

  test.each([
    ['another site without a scheme', '//evil.com'],
    ['another site', 'https://evil.com'],
    ['another site with an allowed path', `https://evil.com${ITEM}`],
    ['another site through //', `/${ITEM}`],
    ['a backslash', `/\\evil.com${ITEM}`],
    ['a script', 'javascript:alert(1)'],
    ['a path that climbs out', '/recurring/../admin'],
    ['an id that climbs out', `${ITEM}/../../admin`],
    ['an encoded path', '%2F%2Fevil.com'],
    ['a query', `${ITEM}?openExternalBrowser=1`],
    ['a line break', `${ITEM}\n`],
    ['another page', '/home'],
    ['a list page', '/recurring'],
    ['two values', [ITEM, ITEM]],
    ['nothing', undefined],
    ['an empty value', ''],
  ])('drops %s', (_name, value) => {
    expect(toReturnPath(value)).toBeNull();
  });
});
