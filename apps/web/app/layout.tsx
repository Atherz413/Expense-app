import type { Metadata, Viewport } from 'next';
import { Bangers, IBM_Plex_Sans_Thai, Kanit } from 'next/font/google';
import type { ReactNode } from 'react';
import { QueryProvider } from '@/components/query-provider';
import './globals.css';

// design-system ข้อ 2.1: เปลี่ยนฟอนต์ที่นี่ที่เดียว
const bangers = Bangers({ weight: '400', subsets: ['latin'], variable: '--font-bangers' });
const kanit = Kanit({
  // Stitch ใช้ 500 (ป้าย 12 px), 600 (หัวข้อ / ยอด), 700 (ยอดใหญ่ / วันที่บน Home) / 800 ยังใช้ในหน้า Auth
  weight: ['500', '600', '700', '800'],
  subsets: ['thai', 'latin'],
  variable: '--font-kanit',
});
const plexThai = IBM_Plex_Sans_Thai({
  // 500 = chip ตัวกรอง (Stitch label-sm)
  weight: ['400', '500', '600'],
  subsets: ['thai', 'latin'],
  variable: '--font-plex-thai',
});

export const metadata: Metadata = {
  // ชื่อแอปยังไม่ได้ตั้ง (spec ข้อ 16)
  title: 'บัญชีรายรับรายจ่าย',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // ต้องมีเพื่อให้ env(safe-area-inset-*) มีค่าตอนเป็น PWA (design-system ข้อ 4.2)
  viewportFit: 'cover',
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
