import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { controlClass, Field, type FieldTexts } from './field';

type PickerFieldProps = Pick<FieldTexts, 'label' | 'optional' | 'fromAi' | 'error'> & {
  hideLabel?: boolean;
  /** ใน dialog บันทึกการจ่าย: สูง 44 px 12 (design-system 8.6 #10) */
  compact?: boolean;
  icon: LucideIcon;
  endIcon: LucideIcon;
  value: string;
  /** วันที่ใช้ Kanit 600 (Stitch) ช่องอื่นใช้ Plex */
  valueClassName?: string;
  onOpen: () => void;
};

/** หน้าตาแบบช่องกรอก แต่แตะแล้วเปิด dialog ให้เลือก เช่น วันที่ ช่องทางจ่าย */
export function PickerField({
  icon: Icon,
  endIcon: EndIcon,
  value,
  valueClassName,
  compact,
  onOpen,
  ...texts
}: PickerFieldProps) {
  return (
    <Field {...texts}>
      {(control) => (
        <button
          type="button"
          id={control.id}
          // ให้ screen reader อ่านทั้งชื่อช่องและค่าที่เลือกอยู่
          aria-labelledby={`${control.id}-label ${control.id}`}
          aria-describedby={control['aria-describedby']}
          aria-haspopup="dialog"
          onClick={onOpen}
          className={cn(
            controlClass,
            // Stitch: px 16 / py 12 → สูง 48 ไอคอน 16
            'flex cursor-pointer items-center gap-2 text-left',
            compact ? 'h-11' : 'h-12 px-4',
            texts.error && 'border-destructive',
          )}
        >
          <Icon aria-hidden className="size-4 shrink-0" />
          <span className={cn('min-w-0 flex-1 truncate', valueClassName)}>{value}</span>
          <EndIcon aria-hidden className="size-4 shrink-0" />
        </button>
      )}
    </Field>
  );
}
