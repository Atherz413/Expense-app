import type { RecurringMode } from '@expense/shared';
import { useId } from 'react';
import { FieldMessage, fieldLabelClass } from '@/components/ui/field';
import { MODE_OPTIONS } from '@/lib/labels';
import { cn } from '@/lib/utils';

type ModeFieldProps = {
  value: RecurringMode;
  onChange: (mode: RecurringMode) => void;
  error?: string;
};

/** การ์ดเลือกโหมด 2 ใบ อธิบายความต่างในตัว (design-system 5.2 #7, 8.6 #3) */
export function ModeField({ value, onChange, error }: ModeFieldProps) {
  const name = useId();
  return (
    <div>
      <span aria-hidden className={cn('mb-1 block', fieldLabelClass)}>
        โหมด
      </span>
      <div
        role="radiogroup"
        aria-label="โหมด"
        aria-describedby={error && `${name}-message`}
        className="flex flex-col gap-3"
      >
        {MODE_OPTIONS.map((option) => (
          <label
            key={option.value}
            className={cn(
              'group flex cursor-pointer items-start gap-2 rounded-md border-2 border-border bg-card p-3',
              'has-checked:border-ink has-checked:shadow-hard-sm',
              'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              aria-labelledby={`${name}-${option.value}`}
              aria-describedby={`${name}-${option.value}-description`}
              className="sr-only"
            />
            <span
              aria-hidden
              className="mt-1 flex size-4 shrink-0 items-center justify-center rounded-full border-2 border-ink"
            >
              <span className="hidden size-2 rounded-full bg-ink group-has-checked:block" />
            </span>
            <span className="flex min-w-0 flex-col gap-1">
              <span id={`${name}-${option.value}`} className={fieldLabelClass}>
                {option.label}
              </span>
              <span
                id={`${name}-${option.value}-description`}
                className="text-sm text-pretty text-ink-secondary"
              >
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </div>
      <FieldMessage id={`${name}-message`} error={error} />
    </div>
  );
}
