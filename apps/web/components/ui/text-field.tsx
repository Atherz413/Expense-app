import { TriangleAlert } from 'lucide-react';
import { type ComponentProps, useId } from 'react';
import { cn } from '@/lib/utils';

type TextFieldProps = ComponentProps<'input'> & {
  label: string;
  /** คำแนะนำใต้ช่อง ซ่อนเมื่อมี error */
  hint?: string;
  error?: string;
};

/** ช่องกรอก + label + error ใต้ช่อง (design-system ข้อ 3.2, 4.1 #5, 5.2) */
export function TextField({ label, hint, error, className, ...props }: TextFieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm">
        {label}
      </label>
      <div className="relative isolate">
        {/* กล่องเน้นด้านหลัง เห็นเฉพาะตอนกำลังพิมพ์ */}
        <input
          id={id}
          aria-invalid={Boolean(error)}
          aria-describedby={error || hint ? messageId : undefined}
          className={cn(
            'peer h-11 w-full rounded-md border-2 border-input bg-card px-3 text-base outline-none',
            'placeholder:text-ink-muted focus:border-ink aria-invalid:border-destructive',
            className,
          )}
          {...props}
        />
        <span
          aria-hidden
          className="absolute -inset-[5px] -z-10 hidden -skew-x-8 bg-teal peer-focus:block"
        />
      </div>
      {/* 🔍 รีวิว: ห่าง 6 px ไม่ใช่ 4 px ตาม design-system 4.1 #5 ไม่งั้นกล่องเน้น (ยื่นออกมา 5 px) ทับวรรณยุกต์ */}
      {error ? (
        <p
          id={messageId}
          className="mt-1.5 flex items-start gap-1 text-[13px] leading-normal text-destructive"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={messageId} className="mt-1.5 text-[13px] leading-normal text-ink-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
