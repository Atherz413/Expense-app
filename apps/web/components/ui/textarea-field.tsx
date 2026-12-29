import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClass, Field, type FieldTexts } from './field';

type TextareaFieldProps = ComponentProps<'textarea'> & FieldTexts;

export function TextareaField({
  label,
  optional,
  fromAi,
  counter,
  hint,
  error,
  className,
  ...props
}: TextareaFieldProps) {
  return (
    <Field {...{ label, optional, fromAi, counter, hint, error }}>
      {(control) => (
        <textarea
          {...control}
          className={cn(controlClass, 'block h-17 resize-none py-2', className)}
          {...props}
        />
      )}
    </Field>
  );
}
