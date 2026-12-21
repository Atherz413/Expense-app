import type { Metadata } from 'next';
import { connection } from 'next/server';
import { HomeScreen } from '@/components/home/home-screen';

export const metadata: Metadata = { title: 'หน้าหลัก' };

export default async function HomePage() {
  // วันที่ใน header ต้องเป็นวันนี้ ไม่ใช่วันที่ build (ไม่ prerender เป็นหน้า static)
  await connection();
  return <HomeScreen />;
}
