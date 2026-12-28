import { describe, expect, test } from 'vitest';
import { getRedirect, pathAfterLogin } from './route-access';

const ITEM = '/recurring/0193d7a0-0000-7000-8000-000000000001';

describe('guest', () => {
  test.each(['/', '/login', '/register'])('can open %s', (path) => {
    expect(getRedirect(path, null)).toBeNull();
  });

  test.each(['/home', '/admin', '/admin/users', '/anything'])('%s goes to login', (path) => {
    expect(getRedirect(path, null)).toBe('/login');
  });

  test('the page of a recurring item is remembered for after login', () => {
    expect(getRedirect(ITEM, null)).toBe(`/login?next=${ITEM}`);
  });

  test.each(['/recurring', '/recurring/new', '/recurring/abc'])('%s is not remembered', (path) => {
    expect(getRedirect(path, null)).toBe('/login');
  });
});

describe('USER', () => {
  test.each(['/home', '/administer'])('can open %s', (path) => {
    expect(getRedirect(path, 'USER')).toBeNull();
  });

  test.each(['/admin', '/admin/users', '/', '/login', '/register'])('%s goes home', (path) => {
    expect(getRedirect(path, 'USER')).toBe('/home');
  });
});

describe('ADMIN', () => {
  test.each(['/admin', '/admin/users'])('can open %s', (path) => {
    expect(getRedirect(path, 'ADMIN')).toBeNull();
  });

  test.each(['/home', '/', '/login'])('%s goes to admin', (path) => {
    expect(getRedirect(path, 'ADMIN')).toBe('/admin');
  });
});

describe('pathAfterLogin', () => {
  test('a USER goes back to the page', () => {
    expect(pathAfterLogin('/home', ITEM)).toBe(ITEM);
  });

  test('without a page a USER goes home', () => {
    expect(pathAfterLogin('/home', null)).toBe('/home');
  });

  test('an ADMIN always goes to /admin', () => {
    expect(pathAfterLogin('/admin', ITEM)).toBe('/admin');
  });
});
