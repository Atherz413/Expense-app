'use client';

import { TriangleAlert, X } from 'lucide-react';
import { toast, Toaster } from 'sonner';
import { Button } from './button';

const ERROR_DURATION_MS = 6000;
const ERROR_TOAST_ID = 'error';

/** ใช้กับ error ที่ไม่ใช่ของช่องใดช่องหนึ่ง (spec ข้อ 11.1) อันใหม่แทนอันเดิม ไม่ซ้อนกัน */
export function showErrorToast(message: string) {
  toast.custom(
    (id) => (
      <div
        role="alert"
        className="flex w-full items-center gap-2 rounded-md border-2 border-ink bg-card pl-3 font-body text-sm shadow-hard-sm"
      >
        <TriangleAlert aria-hidden className="size-5 shrink-0 text-destructive" />
        <span className="flex-1 py-2 tabular-nums">{message}</span>
        <Button variant="icon" aria-label="ปิดการแจ้งเตือน" onClick={() => toast.dismiss(id)}>
          <X aria-hidden className="size-5" />
        </Button>
      </div>
    ),
    { id: ERROR_TOAST_ID, duration: ERROR_DURATION_MS },
  );
}

/** ด้านบนจอ ใต้รอยบากของเครื่อง (design-system ข้อ 5.4 #4) */
export function AppToaster() {
  const offset = { top: 'calc(env(safe-area-inset-top) + 8px)', left: '16px', right: '16px' };
  return <Toaster position="top-center" offset={offset} mobileOffset={offset} />;
}
