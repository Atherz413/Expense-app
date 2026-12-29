import type { Metadata, Viewport } from 'next';
import { Bangers, IBM_Plex_Sans_Thai, Kanit } from 'next/font/google';
import type { ReactNode } from 'react';
import { QueryProvider } from '@/components/query-provider';
import { APP_FULL_NAME, APP_NAME } from '@/lib/app-name';
import { THEME_COLOR } from '@/lib/theme-color';
import './globals.css';

// design-system ข้อ 2.1: เปลี่ยนฟอนต์ที่นี่ที่เดียว
const bangers = Bangers({ weight: '400', subsets: ['latin'], variable: '--font-bangers' });
// โหลดเฉพาะน้ำหนักที่หน้าจอใช้จริง (วัดจาก computed style ทุกหน้า 22 Dec 2026) + subset ไทย / ละติน
const kanit = Kanit({
  // 500 ป้าย 12 px / 600 หัวข้อ ยอด label / 700 ยอดใหญ่ วันที่บน Home หัวข้อ dialog
  weight: ['500', '600', '700'],
  subsets: ['thai', 'latin'],
  variable: '--font-kanit',
});
const plexThai = IBM_Plex_Sans_Thai({
  // 400 เนื้อความ / 500 chip ตัวกรอง "(ไม่บังคับ)" ตัวนับ (Stitch label-sm) / 600 หัวกลุ่มใน dialog กรองหมวด วันนี้ในปฏิทิน
  weight: ['400', '500', '600'],
  subsets: ['thai', 'latin'],
  variable: '--font-plex-thai',
});

export const metadata: Metadata = {
  title: { default: APP_FULL_NAME, template: `%s - ${APP_NAME}` },
  // ชื่อใต้ไอคอนบน iPhone / ห้ามใช้ black-translucent (design-system ข้อ 4.2)
  appleWebApp: { title: APP_NAME, statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // ต้องมีเพื่อให้ env(safe-area-inset-*) มีค่าตอนเป็น PWA (design-system ข้อ 4.2)
  viewportFit: 'cover',
  // สีแถบสถานะ หน้าพื้นเข้มตั้งทับเองที่ page
  themeColor: THEME_COLOR.light,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="th" className={`${bangers.variable} ${kanit.variable} ${plexThai.variable}`}>
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
