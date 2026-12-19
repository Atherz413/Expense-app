'use client';

import { Ellipsis } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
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
  return (
    // ไม่ใช้ modal เพราะข้อ "ลบ" เปิด dialog ต่อทันที สองชั้นจะแย่ง focus กัน
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="icon"
          aria-label={`ตัวเลือกเพิ่มเติม ${label}`}
          className="shrink-0 rounded-md data-[state=open]:bg-accent"
        >
          <Ellipsis aria-hidden className="size-5" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          collisionPadding={16}
          className="z-30 w-35 divide-y divide-border rounded-md border-2 border-ink bg-popover text-popover-foreground shadow-hard-sm"
        >
          <DropdownMenu.Item className={itemClass} onSelect={onEdit}>
            แก้ไข
          </DropdownMenu.Item>
          <DropdownMenu.Item className={cn(itemClass, 'text-destructive')} onSelect={onDelete}>
            ลบ
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
