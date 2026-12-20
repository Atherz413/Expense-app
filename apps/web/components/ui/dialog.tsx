'use client';

import { X } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import { Button } from './button';

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** แบบรายการให้เลือก: หัวติดด้านบนพร้อมปุ่ม ✕ และเนื้อหาชิดขอบ */
  variant?: 'form' | 'list';
  /** ปิดไม่ได้ระหว่างบันทึก */
  locked?: boolean;
  children: ReactNode;
};

/** กรอบของทุก dialog (design-system ข้อ 5.4 #5) */
export function Dialog({ open, onClose, locked = false, ...content }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={(isOpen) => !isOpen && !locked && onClose()}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-ink/60 pt-[calc(env(safe-area-inset-top)+16px)] pr-[calc(env(safe-area-inset-right)+16px)] pb-[calc(env(safe-area-inset-bottom)+16px)] pl-[calc(env(safe-area-inset-left)+16px)]">
          <DialogContent onClose={onClose} {...content} />
        </RadixDialog.Overlay>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}

function DialogContent({
  onClose,
  title,
  variant = 'form',
  children,
}: Pick<DialogProps, 'onClose' | 'title' | 'variant' | 'children'>) {
  // Radix คืน focus ให้เฉพาะ Dialog.Trigger ซึ่งแอปนี้ไม่ได้ใช้ จึงจำปุ่มที่เปิดไว้เอง
  const [opener] = useState(() => document.activeElement);
  return (
    <RadixDialog.Content
      aria-describedby={undefined}
      onOpenAutoFocus={focusTextFieldOrDialog}
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        if (opener instanceof HTMLElement) opener.focus();
      }}
      onInteractOutside={(event) => {
        // ปิด toast ไม่ใช่การแตะนอก dialog
        if ((event.target as Element).closest('[data-sonner-toaster]')) event.preventDefault();
      }}
      className="w-full max-w-100 rounded-md border-2 border-ink bg-card text-card-foreground shadow-hard-lg outline-none"
    >
      {variant === 'list' ? (
        <>
          <div className="sticky top-0 z-10 flex items-center justify-between rounded-t-sm border-b-2 border-ink bg-card py-1 pr-1 pl-4">
            <DialogTitle>{title}</DialogTitle>
            <Button variant="icon" aria-label="ปิด" onClick={onClose}>
              <X aria-hidden className="size-5" />
            </Button>
          </div>
          {children}
        </>
      ) : (
        <div className="p-5">
          <DialogTitle>{title}</DialogTitle>
          {children}
        </div>
      )}
    </RadixDialog.Content>
  );
}

/** มีช่องพิมพ์ → พิมพ์ได้ทันที ไม่มี → focus ที่ตัว dialog ไม่ให้เส้น focus ขึ้นที่ปุ่มแรกทั้งที่เปิดด้วยการแตะ */
function focusTextFieldOrDialog(event: Event) {
  const dialog = event.currentTarget as HTMLElement;
  if (dialog.querySelector('input[type="text"], input:not([type])')) return;
  event.preventDefault();
  dialog.focus();
}

const DialogTitle = ({ children }: { children: ReactNode }) => (
  <RadixDialog.Title className="font-heading text-xl leading-snug font-semibold break-words">
    {children}
  </RadixDialog.Title>
);

/** ปุ่มยกเลิกซ้าย ปุ่มยืนยันขวา */
export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="mt-5 flex items-center gap-3 [&>*:last-child]:flex-1">{children}</div>;
}
