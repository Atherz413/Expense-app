import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type OptionProps = { selected: boolean; onSelect: () => void; children: ReactNode };

export const OptionList = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y divide-border">{children}</ul>
);

/**
 * หนึ่งตัวเลือกใน dialog แบบรายการ ตัวที่เลือกมี ✓ ไม่ใช้สีอย่างเดียว
 * Stitch: `px 16 / py 8` Plex 14 / 20 ✓ 16 (design-system 8.5 #7)
 */
export const Option = ({ selected, onSelect, children }: OptionProps) => (
  <li>
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 px-4 py-2 text-left text-sm',
        'focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ink',
        selected
          ? 'bg-ink text-paper focus-visible:outline-paper'
          : 'hover:bg-paper active:bg-accent',
      )}
    >
      <span className="min-w-0 break-words">{children}</span>
      {selected && <Check aria-hidden className="size-4 shrink-0" strokeWidth={2.5} />}
    </button>
  </li>
);
