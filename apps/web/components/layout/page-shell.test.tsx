import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { PageShell } from './page-shell';

test('shows the page name and a way back to the fixed parent page', () => {
  render(
    <PageShell title="หมวด" width="list" back={{ href: '/home', icon: 'back' }}>
      เนื้อหา
    </PageShell>,
  );
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('หมวด');
  expect(screen.getByRole('link', { name: 'กลับ' }).getAttribute('href')).toBe('/home');
});

test('a full screen form is closed instead', () => {
  render(
    <PageShell title="บันทึกรายการ" width="form" back={{ href: '/home', icon: 'close' }}>
      ฟอร์ม
    </PageShell>,
  );
  expect(screen.getByRole('link', { name: 'ปิด' })).toBeTruthy();
});
