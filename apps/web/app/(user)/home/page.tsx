import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import { HomeScreen } from '@/components/home/home-screen';
import { THEME_COLOR } from '@/lib/theme-color';

export const metadata: Metadata = { title: 'หน้าหลัก' };
export const viewport: Viewport = { themeColor: THEME_COLOR.dark };

export default async function HomePage() {
  // วันที่ใน header ต้องเป็นวันนี้ ไม่ใช่วันที่ build (ไม่ prerender เป็นหน้า static)
  await connection();
  return <HomeScreen />;
}
