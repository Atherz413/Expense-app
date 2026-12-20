'use client';

import { Check, TriangleAlert, X } from 'lucide-react';
import { toast, Toaster } from 'sonner';
import { Button } from './button';

const ERROR_DURATION_MS = 6000;
const SUCCESS_DURATION_MS = 4000;
const ERROR_TOAST_ID = 'error';

/** dialog ที่เปิดอยู่ปิดการกดของทั้งหน้า แต่ toast ต้องยังปิดได้ */
const STILL_PRESSABLE = { pointerEvents: 'auto' } as const;

/** ใช้กับ error ที่ไม่ใช่ของช่องใดช่องหนึ่ง (spec ข้อ 11.1) อันใหม่แทนอันเดิม ไม่ซ้อนกัน */
export function showErrorToast(message: string) {
  toast.custom(
    (id) => (
      <div
        role="alert"
        style={STILL_PRESSABLE}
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

export function showSuccessToast(message: string) {
  toast.custom(
    () => (
      <div
        role="status"
        style={STILL_PRESSABLE}
        className="flex min-h-11 w-full items-center gap-2 rounded-md border-2 border-ink bg-card px-3 py-2 font-body text-sm shadow-hard-sm"
      >
        <Check aria-hidden className="size-5 shrink-0 text-success-strong" />
        {message}
      </div>
    ),
    { duration: SUCCESS_DURATION_MS },
  );
}

/** ด้านบนจอ ใต้รอยบากของเครื่อง และใต้ header สูง 56 px ถ้ามี (design-system ข้อ 5.4 #4) */
export function AppToaster({ belowHeader = false }: { belowHeader?: boolean }) {
  const top = `calc(env(safe-area-inset-top) + ${belowHeader ? 64 : 8}px)`;
  const side = (edge: 'left' | 'right') => `calc(env(safe-area-inset-${edge}) + 16px)`;
  const offset = { top, left: side('left'), right: side('right') };
  return <Toaster position="top-center" offset={offset} mobileOffset={offset} />;
}
