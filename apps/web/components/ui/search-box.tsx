'use client';

import { Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

type SearchBoxProps = {
  /** คำค้นปัจจุบันใน URL */
  value: string;
  onSearch: (q: string) => void;
  /** ข้อความสำหรับ screen reader และ placeholder */
  label: string;
  placeholder: string;
  /** หน่วงหลังหยุดพิมพ์ ไม่ให้ยิง api ทุกตัวอักษร */
  delayMs: number;
};

/** ช่องค้นหาที่ค้นเองหลังหยุดพิมพ์ (design-system 8.2 #1) ใช้ในหน้าประวัติและรายชื่อผู้ใช้ */
export function SearchBox({ value, onSearch, label, placeholder, delayMs }: SearchBoxProps) {
  const id = useId();
  const [text, setText] = useState(value);
  // URL เปลี่ยนจากที่อื่น (ล้างตัวกรอง / ย้อนกลับ) → ช่องค้นหาตาม
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setText(value);
  }

  useEffect(() => {
    const q = text.trim();
    if (q === value) return;
    const timer = setTimeout(() => onSearch(q), delayMs);
    return () => clearTimeout(timer);
  }, [text, value, onSearch, delayMs]);

  // design-system 8.2 #1: ขอบ 2 เงา 2 px px 12 py 8 ไอคอน 16 ตัวอักษร 14
  return (
    <div className="flex items-center gap-2 rounded-md border-2 border-ink bg-card px-3 py-2 shadow-hard-xs focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search aria-hidden className="size-4 shrink-0" />
      <input
        id={id}
        type="search"
        value={text}
        maxLength={100}
        placeholder={placeholder}
        onChange={(event) => setText(event.target.value)}
        className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-ink-muted"
      />
    </div>
  );
}
