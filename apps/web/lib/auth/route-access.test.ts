import { describe, expect, test } from 'vitest';
import { getRedirect } from './route-access';

describe('guest', () => {
  test.each(['/', '/login', '/register'])('can open %s', (path) => {
    expect(getRedirect(path, null)).toBeNull();
  });

  test.each(['/home', '/admin', '/admin/users', '/anything'])('%s goes to login', (path) => {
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
