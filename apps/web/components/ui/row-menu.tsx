'use client';

import { Ellipsis } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { useRef } from 'react';
import { cn } from '@/lib/utils';
import { Button } from './button';

type RowMenuProps = {
  /** ชื่อแถว ใช้บอก screen reader ว่าเมนูนี้ของแถวไหน */
  label: string;
  onEdit: () => void;
  onDelete: () => void;
};

const itemClass =
  'flex min-h-11 cursor-pointer items-center px-4 text-base outline-none data-highlighted:bg-accent';

/** เมนู ⋯ ท้ายแถว (session-guide ข้อ 6.4) */
export function RowMenu({ label, onEdit, onDelete }: RowMenuProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  // ทำหลังเมนูปิดและ focus กลับมาที่ปุ่ม ⋯ แล้ว dialog ที่เปิดต่อจึงรู้ว่าต้องคืน focus ให้ปุ่มไหน
  const chosen = useRef<(() => void) | null>(null);
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button
          ref={trigger}
          variant="icon"
          aria-label={`ตัวเลือกเพิ่มเติม ${label}`}
          // design-system 8.1 #9: เห็นเป็นกล่อง 24 (ไอคอน 16) แต่พื้นที่กดกว้าง 44
          className="relative size-6 shrink-0 rounded-md after:absolute after:-inset-2.5 data-[state=open]:bg-accent"
        >
          <Ellipsis aria-hidden className="size-4" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          collisionPadding={16}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.focus();
            chosen.current?.();
            chosen.current = null;
          }}
          className="z-30 w-35 divide-y divide-border rounded-md border-2 border-ink bg-popover text-popover-foreground shadow-hard-sm"
        >
          <DropdownMenu.Item className={itemClass} onSelect={() => (chosen.current = onEdit)}>
            แก้ไข
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={cn(itemClass, 'text-destructive')}
            onSelect={() => (chosen.current = onDelete)}
          >
            ลบ
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
