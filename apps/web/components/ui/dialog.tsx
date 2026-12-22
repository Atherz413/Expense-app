'use client';

import { X } from 'lucide-react';
import { Dialog as RadixDialog } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import { cn } from '@/lib/utils';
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

/** กรอบของทุก dialog (design-system ข้อ 5.4 #5, 8.5 #6–#8) */
export function Dialog({ open, onClose, locked = false, ...content }: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={(isOpen) => !isOpen && !locked && onClose()}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 grid grid-cols-[minmax(0,1fr)] place-items-center overflow-y-auto bg-ink/60 pt-[calc(env(safe-area-inset-top)+16px)] pr-[calc(env(safe-area-inset-right)+16px)] pb-[calc(env(safe-area-inset-bottom)+16px)] pl-[calc(env(safe-area-inset-left)+16px)]">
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
      // Stitch: กว้างไม่เกิน 384 ขอบ 2 มุม 4 เงา 3 px
      className="w-full max-w-sm rounded-md border-2 border-ink bg-card text-card-foreground shadow-hard-sm outline-none"
    >
      {variant === 'list' ? (
        <>
          {/* Stitch: หัวพื้น paper `px 16 / py 12` เส้นล่าง 2 / หัวข้อ Kanit 600 18 / 24 / ✕ 16 ในพื้นที่กด 44 */}
          <div className="sticky top-0 z-10 flex items-center justify-between rounded-t-sm border-b-2 border-ink bg-paper py-3 pr-2 pl-4">
            <DialogTitle className="text-headline font-semibold">{title}</DialogTitle>
            <Button variant="icon" aria-label="ปิด" onClick={onClose}>
              <X aria-hidden className="size-4" strokeWidth={2.5} />
            </Button>
          </div>
          {children}
        </>
      ) : (
        // Stitch: `p 24` หัวข้อ Kanit 700 20 / 26
        <div className="p-6">
          <DialogTitle className="text-headline-lg font-bold">{title}</DialogTitle>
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

const DialogTitle = ({ children, className }: { children: ReactNode; className: string }) => (
  <RadixDialog.Title className={cn('font-heading break-words', className)}>
    {children}
  </RadixDialog.Title>
);

type DialogActionsProps = {
  /** กว้างเท่ากัน (Stitch ยืนยันลบรายการ) / ไม่ใส่ = ปุ่มขวากว้างกว่า 1.45 เท่า (Stitch เพิ่มหมวด / ลบหมวด) */
  even?: boolean;
  /** ใน form ที่มีระยะ 16 อยู่แล้วใช้ "mt-1" */
  className?: string;
  children: ReactNode;
};

/** ปุ่มยกเลิกซ้าย ปุ่มยืนยันขวา / Stitch: ห่างเนื้อหา 20 ระหว่างปุ่ม 12 ปุ่มสูง 44 */
export function DialogActions({ even, className, children }: DialogActionsProps) {
  return (
    <div
      className={cn(
        'mt-5 grid items-center gap-3 [&>button]:h-11',
        even ? 'grid-cols-2' : 'grid-cols-[1fr_1.45fr]',
        className,
      )}
    >
      {children}
    </div>
  );
}
