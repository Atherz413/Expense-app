import { TriangleAlert } from 'lucide-react';
import { type ReactNode, useId } from 'react';

export type FieldTexts = {
  label: string;
  /** ต่อท้าย label ว่า "(ไม่บังคับ)" */
  optional?: boolean;
  /** ค่าในช่องมาจาก AI และยังไม่ถูกแก้ */
  fromAi?: boolean;
  /** ตัวนับชิดขวา เช่น "24 / 200" */
  counter?: string;
  /** คำแนะนำใต้ช่อง ซ่อนเมื่อมี error */
  hint?: string;
  error?: string;
};

type ControlProps = { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string };

type FieldProps = FieldTexts & {
  /** label อ่านได้ด้วย screen reader อย่างเดียว */
  hideLabel?: boolean;
  children: (control: ControlProps) => ReactNode;
};

/**
 * หน้าตาของช่องกรอกทุกแบบ ความสูงกำหนดเองในแต่ละช่อง (design-system 8.5 #1–#2)
 * ตัวอักษร 16 / 24 ห้ามเล็กกว่านี้: iOS ซูมหน้าเองเมื่อแตะช่องที่เล็กกว่า 16 px (Stitch 14 / 20)
 * Stitch: ขอบ 2 `navy-950` มุม 4 เงา 2 px / focus = เส้น teal 2 px + เงา teal 3 px
 * (ช่องพิมพ์ขึ้นทุกครั้งที่ focus ส่วนปุ่มเปิด dialog ขึ้นเฉพาะคีย์บอร์ด เพราะใช้ focus-visible)
 */
export const controlClass =
  'w-full rounded-md border-2 border-ink bg-card px-3 text-base leading-6 text-ink shadow-hard-xs outline-none ' +
  'placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-teal focus-visible:shadow-hard-teal ' +
  'aria-invalid:border-destructive';

/** label ของช่องกรอก: Kanit 600 16 / 22 (Stitch title-md) */
export const fieldLabelClass = 'font-heading text-title font-semibold text-ink';

/** ป้าย "AI" ข้างชื่อช่อง อยู่นอก label ชื่อช่องจึงไม่เปลี่ยน (Stitch: px 4 ขอบ 1 มุม 4 Kanit 12) */
export const AiMark = () => (
  <span className="rounded-md border border-primary bg-info px-1 font-heading text-xs leading-tight font-medium text-info-foreground">
    AI
  </span>
);

/** label + ช่องกรอก + error ใต้ช่อง (design-system ข้อ 3.2, 4.1 #5, 5.2) */
export function Field({
  label,
  optional,
  fromAi,
  counter,
  hint,
  error,
  hideLabel,
  children,
}: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div>
      <div className={hideLabel ? 'sr-only' : 'mb-1 flex items-baseline justify-between gap-2'}>
        <span className="flex items-baseline gap-1">
          <label id={`${id}-label`} htmlFor={id} className={fieldLabelClass}>
            {label}
          </label>
          {fromAi && <AiMark />}
          {optional && <span className="text-xs font-medium text-ink">(ไม่บังคับ)</span>}
        </span>
        {counter && (
          <span className="text-xs font-medium text-ink-secondary tabular-nums">{counter}</span>
        )}
      </div>
      {children({
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': error || hint ? messageId : undefined,
      })}
      <FieldMessage id={messageId} error={error} hint={hint} />
    </div>
  );
}

type FieldMessageProps = { id: string; error?: string; hint?: string };

/** ห่างช่อง 6 px ไม่ให้เงาของช่องทับวรรณยุกต์ (design-system ข้อ 4.1 #5) */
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
