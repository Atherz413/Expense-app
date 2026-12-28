// @vitest-environment node
import { expect, test } from 'vitest';
import { pngSize } from '@/test/png-size';
import manifest from './manifest';

test('has everything a phone needs to install the app', () => {
  expect(manifest()).toMatchObject({
    id: '/',
    scope: '/',
    start_url: '/home',
    display: 'standalone',
    lang: 'th',
    name: 'จดหน่อย - บัญชีรายรับรายจ่าย',
    short_name: 'จดหน่อย',
    theme_color: '#0a1128',
    background_color: '#0a1128',
  });
});

test('icons exist at the size they claim, plain and maskable', () => {
  const icons = manifest().icons ?? [];
  expect(icons.map((icon) => `${icon.sizes} ${icon.purpose}`).sort()).toEqual([
    '192x192 any',
    '192x192 maskable',
    '512x512 any',
    '512x512 maskable',
  ]);
  for (const { src, sizes } of icons) {
    const { width, height } = pngSize(`public${src}`);
    expect(`${width}x${height}`).toBe(sizes);
  }
  expect(pngSize('app/apple-icon.png')).toEqual({ width: 180, height: 180 });
  expect(pngSize('app/icon.png')).toEqual({ width: 48, height: 48 });
});
