import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClass, Field, type FieldTexts } from './field';

type TextareaFieldProps = ComponentProps<'textarea'> & FieldTexts;

export function TextareaField({
  label,
  optional,
  counter,
  hint,
  error,
  className,
  ...props
}: TextareaFieldProps) {
  return (
    <Field {...{ label, optional, counter, hint, error }}>
      {(control) => (
        <textarea
          {...control}
          className={cn(controlClass, 'block h-18 resize-none py-2 leading-normal', className)}
          {...props}
        />
      )}
    </Field>
  );
}
