import type { MetadataRoute } from 'next';
import { APP_FULL_NAME, APP_NAME } from '@/lib/app-name';
import { HOME_PATH } from '@/lib/nav-items';
import { THEME_COLOR } from '@/lib/theme-color';

/** ไอคอนเดียวกันใช้ได้ทั้ง 2 แบบ ส่วนสำคัญอยู่ในเขตปลอดภัยของ maskable แล้ว (แยกรายการ ไม่ใช้ "any maskable") */
const icons = (['any', 'maskable'] as const).flatMap((purpose) =>
  [192, 512].map((size) => ({
    src: `/icons/icon-${size}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose,
  })),
);

/** ติดตั้งบนหน้าจอมือถือ (SRS FR-90, spec ข้อ 10 PWA และชื่อแอป) */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    scope: '/',
    // ไม่ใช้ "/" เพราะคนที่ยังไม่ login จะเจอ landing / proxy.ts พาไป /login หรือ /admin เอง
    start_url: HOME_PATH,
    name: APP_FULL_NAME,
    short_name: APP_NAME,
    description: 'จดรายรับรายจ่ายเร็วบนมือถือ สแกนสลิปด้วย AI',
    lang: 'th',
    display: 'standalone',
    theme_color: THEME_COLOR.dark,
    background_color: THEME_COLOR.dark,
    icons,
  };
}
