import { useId } from 'react';
import { cn } from '@/lib/utils';

type SegmentedToggleProps<Value extends string> = {
  label: string;
  value: Value | null;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
  disabled?: boolean;
  invalid?: boolean;
};

/** ปุ่มคู่เลือกได้อย่างเดียว เช่น รายจ่าย / รายรับ (design-system ข้อ 5.2 #2) */
export function SegmentedToggle<Value extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  invalid,
}: SegmentedToggleProps<Value>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        'flex h-11 -skew-x-8 overflow-hidden rounded-md border-2 border-ink bg-card',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink',
        invalid && 'border-destructive',
      )}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            'flex flex-1 cursor-pointer items-center justify-center font-heading font-semibold',
            'has-checked:bg-ink has-checked:text-paper',
            disabled && 'cursor-not-allowed opacity-60',
          )}
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            disabled={disabled}
            onChange={() => onChange(option.value)}
            className="sr-only"
          />
          <span className="skew-x-8">{option.label}</span>
        </label>
      ))}
    </div>
  );
}
