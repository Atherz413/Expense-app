import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { AppNameBadge } from './app-name-badge';

test('shows the app name in a font that has Thai letters', () => {
  render(<AppNameBadge />);
  const badge = screen.getByText('จดหน่อย').parentElement;
  expect(badge?.className).toContain('font-heading');
  expect(badge?.className).not.toContain('font-display');
});
