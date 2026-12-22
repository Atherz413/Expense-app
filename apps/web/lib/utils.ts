import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * ขนาดตัวอักษรที่เพิ่มใน globals.css (design-system 8) ต้องบอก tailwind-merge
 * ไม่งั้น text-title ถูกเข้าใจเป็นสี แล้วไปลบ text-ink-secondary ที่อยู่คู่กัน
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: { text: ['title', 'headline', 'headline-lg', 'display', 'home-label', 'home-fab'] },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
