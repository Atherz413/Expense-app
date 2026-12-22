'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { showErrorToast } from '@/components/ui/toast';
import { logoutAction } from '@/lib/auth/actions';
import { LOGIN_PATH } from '@/lib/auth/route-access';

/** ออกจากระบบเฉพาะเครื่องนี้ (spec ข้อ 11) ใช้ในหน้าตั้งค่าและ /admin */
export function LogoutButton() {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function logout() {
    setIsLoggingOut(true);
    try {
      await logoutAction();
      // โหลดหน้าใหม่ทั้งหน้า เพื่อล้างข้อมูลของบัญชีนี้ที่ค้างในหน่วยความจำ
      window.location.assign(LOGIN_PATH);
    } catch {
      setIsLoggingOut(false);
      showErrorToast('ออกจากระบบไม่สำเร็จ กรุณาลองใหม่');
    }
  }

  return (
    <Button
      variant="secondary"
      loading={isLoggingOut}
      loadingText="กำลังออกจากระบบ..."
      onClick={() => void logout()}
    >
      ออกจากระบบ
    </Button>
  );
}
