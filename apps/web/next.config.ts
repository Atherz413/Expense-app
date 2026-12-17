import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // ไม่ให้ next dev สร้าง AGENTS.md: คำสั่งสำหรับ AI ของโปรเจกต์นี้อยู่ใน CLAUDE.md ที่ root
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
