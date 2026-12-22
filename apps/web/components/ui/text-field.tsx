import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClass, Field, type FieldTexts } from './field';

type TextFieldProps = ComponentProps<'input'> & FieldTexts;

export function TextField({
  label,
  optional,
  counter,
  hint,
  error,
  className,
  ...props
}: TextFieldProps) {
  return (
    <Field {...{ label, optional, counter, hint, error }}>
      {(control) => (
        <input {...control} className={cn(controlClass, 'h-10', className)} {...props} />
      )}
    </Field>
  );
}
