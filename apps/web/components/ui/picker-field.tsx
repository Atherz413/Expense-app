import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { controlClass, Field, type FieldTexts } from './field';

type PickerFieldProps = Pick<FieldTexts, 'label' | 'optional' | 'error'> & {
  icon: LucideIcon;
  endIcon: LucideIcon;
  value: string;
  onOpen: () => void;
};

/** หน้าตาแบบช่องกรอก แต่แตะแล้วเปิด dialog ให้เลือก เช่น วันที่ ช่องทางจ่าย */
export function PickerField({
  icon: Icon,
  endIcon: EndIcon,
  value,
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
            'flex h-11 cursor-pointer items-center gap-2 text-left',
            texts.error && 'border-destructive',
          )}
        >
          <Icon aria-hidden className="size-5 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{value}</span>
          <EndIcon aria-hidden className="size-5 shrink-0" />
        </button>
      )}
    </Field>
  );
}
