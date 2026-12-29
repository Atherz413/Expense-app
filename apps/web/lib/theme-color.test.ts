// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { THEME_COLOR } from './theme-color';

const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const token = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1];

test('theme colours are the design tokens', () => {
  expect(THEME_COLOR).toEqual({ dark: token('navy-950'), light: token('paper') });
});
