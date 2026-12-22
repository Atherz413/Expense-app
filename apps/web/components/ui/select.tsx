'use client';

import { Check, ChevronDown } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';
import { cn } from '@/lib/utils';
import { controlClass, Field } from './field';

type SelectFieldProps = {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  /** ซ่อน label (ยังอ่านได้ด้วย screen reader) เมื่อข้อความในช่องบอกอยู่แล้ว เช่น "ย้ายไปที่: …" */
  hideLabel?: boolean;
};

export function SelectField({
  label,
  value,
  options,
  onChange,
  error,
  disabled,
  hideLabel,
}: SelectFieldProps) {
  return (
    <Field label={label} error={error} hideLabel={hideLabel}>
      {(control) => (
        <RadixSelect.Root value={value} onValueChange={onChange} disabled={disabled}>
          <RadixSelect.Trigger
            {...control}
            className={cn(
              controlClass,
              'flex h-10 cursor-pointer items-center justify-between gap-2 text-left',
            )}
          >
            <span className="truncate">
              <RadixSelect.Value />
            </span>
            <ChevronDown aria-hidden className="size-4 shrink-0" />
          </RadixSelect.Trigger>
          <RadixSelect.Portal>
            <RadixSelect.Content
              position="popper"
              sideOffset={4}
              collisionPadding={16}
              className="z-50 max-h-(--radix-select-content-available-height) w-(--radix-select-trigger-width) overflow-hidden rounded-md border-2 border-ink bg-popover text-popover-foreground shadow-hard-sm"
            >
              <RadixSelect.Viewport>
                {options.map((option) => (
                  <RadixSelect.Item
                    key={option.value}
                    value={option.value}
                    className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 text-sm outline-none data-highlighted:bg-accent"
                  >
                    <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
                    <RadixSelect.ItemIndicator>
                      <Check aria-hidden className="size-5" />
                    </RadixSelect.ItemIndicator>
                  </RadixSelect.Item>
                ))}
              </RadixSelect.Viewport>
            </RadixSelect.Content>
          </RadixSelect.Portal>
        </RadixSelect.Root>
      )}
    </Field>
  );
}
