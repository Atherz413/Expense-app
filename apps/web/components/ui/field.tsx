import { TriangleAlert } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { cn } from '@/lib/utils';

export type FieldTexts = {
  label: string;
  /** ต่อท้าย label ว่า "(ไม่บังคับ)" */
  optional?: boolean;
  /** ตัวนับชิดขวา เช่น "24 / 200" */
  counter?: string;
  /** คำแนะนำใต้ช่อง ซ่อนเมื่อมี error */
  hint?: string;
  error?: string;
};

type ControlProps = { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string };

type FieldProps = FieldTexts & {
  /** กล่องฟ้าด้านหลังตอนกำลังพิมพ์ ปิดได้เมื่อข้างในไม่ใช่ช่องกรอกช่องเดียว */
  highlight?: boolean;
  children: (control: ControlProps) => ReactNode;
};

/** หน้าตาของช่องกรอกทุกแบบ ความสูงกำหนดเองในแต่ละช่อง (design-system ข้อ 3.2, 5.2) */
export const controlClass =
  'w-full rounded-md border-2 border-input bg-card px-3 text-base outline-none ' +
  'placeholder:text-ink-muted focus:border-ink aria-invalid:border-destructive';

/** label + ช่องกรอก + error ใต้ช่อง (design-system ข้อ 3.2, 4.1 #5, 5.2) */
export function Field({
  label,
  optional,
  counter,
  hint,
  error,
  highlight = true,
  children,
}: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
        <span>
          <label id={`${id}-label`} htmlFor={id}>
            {label}
          </label>
          {optional && <span className="text-ink-muted"> (ไม่บังคับ)</span>}
        </span>
        {counter && <span className="text-[13px] text-ink-muted tabular-nums">{counter}</span>}
      </div>
      <div className={cn('relative isolate', highlight && 'group/field')}>
        {children({
          id,
          'aria-invalid': Boolean(error),
          'aria-describedby': error || hint ? messageId : undefined,
        })}
        <span
          aria-hidden
          className="absolute -inset-[5px] -z-10 hidden -skew-x-8 bg-teal group-focus-within/field:block"
        />
      </div>
      <FieldMessage id={messageId} error={error} hint={hint} />
    </div>
  );
}

type FieldMessageProps = { id: string; error?: string; hint?: string };

/** ห่างช่อง 6 px ไม่งั้นกล่องเน้นที่ยื่นออกมา 5 px ทับวรรณยุกต์ (design-system ข้อ 4.1 #5) */
export function FieldMessage({ id, error, hint }: FieldMessageProps) {
  if (error) {
    return (
      <p
        id={id}
        role="alert"
        className="mt-1.5 flex items-start gap-1 text-[13px] leading-normal text-destructive"
      >
        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        {error}
      </p>
    );
  }
  if (!hint) return null;
  return (
    <p id={id} className="mt-1.5 text-[13px] leading-normal text-ink-muted">
      {hint}
    </p>
  );
}
