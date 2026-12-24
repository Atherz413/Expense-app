import { useId } from 'react';
import { cn } from '@/lib/utils';
import { FieldMessage, fieldLabelClass } from './field';

type SegmentedToggleProps<Value extends string> = {
  label: string;
  value: Value | null;
  options: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
};

/**
 * ปุ่มคู่เลือกได้อย่างเดียว เช่น รายจ่าย / รายรับ (design-system 8.5 #4)
 * Stitch: กล่องขาวขอบ 2 เงา 2 px `p 4` ระยะ 4 / ปุ่มข้างใน `px 12 / py 8` มุม 4 Kanit 600 16 / 20
 * ตัวที่เลือกพื้น `navy-950` (รายรับพื้นเขียว)
 * เอียง −8° ทั้งกล่องทุกหน้า ข้อความหมุนกลับให้ตั้งตรง (ยึด Stitch หน้ารายละเอียดรายการ — ผู้ใช้เลือก 22 Dec 2026)
 */
export function SegmentedToggle<Value extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  invalid,
  describedBy,
}: SegmentedToggleProps<Value>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-describedby={invalid ? describedBy : undefined}
      className={cn(
        'grid -skew-x-8 gap-1 rounded-md border-2 border-ink bg-card p-1 shadow-hard-xs',
        options.length === 3 ? 'grid-cols-3' : 'grid-cols-2',
        'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink',
        invalid && 'border-destructive',
      )}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            'flex cursor-pointer items-center justify-center rounded-md px-3 py-2 font-heading leading-5 font-semibold',
            option.value === 'INCOME'
              ? 'has-checked:bg-success-strong has-checked:text-paper'
              : 'has-checked:bg-ink has-checked:text-paper',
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

/** SegmentedToggle ในฟอร์ม มี label ด้านบนและ error ด้านล่างแบบช่องอื่น */
export function ToggleField<Value extends string>({
  error,
  hideLabel,
  ...props
}: Omit<SegmentedToggleProps<Value>, 'invalid'> & { error?: string; hideLabel?: boolean }) {
  const messageId = useId();
  return (
    <div>
      {/* ชื่อกลุ่มอ่านจาก aria-label ของ radiogroup อยู่แล้ว / หน้าบันทึกรายการ Stitch ไม่มีป้ายนี้ */}
      {!hideLabel && (
        <span aria-hidden className={cn('mb-1 block', fieldLabelClass)}>
          {props.label}
        </span>
      )}
      <SegmentedToggle {...props} invalid={Boolean(error)} describedBy={messageId} />
      <FieldMessage id={messageId} error={error} />
    </div>
  );
}
