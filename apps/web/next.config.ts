import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // ค่าเริ่มต้นของ next dev พิมพ์ค่าที่ส่งเข้า server action ลง log ซึ่งรวมรหัสผ่านตอน login
  logging: { serverFunctions: false },
  // ไม่ให้ next dev สร้าง AGENTS.md: คำสั่งสำหรับ AI ของโปรเจกต์นี้อยู่ใน CLAUDE.md ที่ root
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
