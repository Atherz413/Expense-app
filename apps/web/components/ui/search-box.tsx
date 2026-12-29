'use client';

import { Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

type SearchBoxProps = {
  /** คำค้นล่าสุดที่ผู้ใช้เลือก (ค่าที่ URL กำลังจะเป็น) */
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
  // value เปลี่ยนทันทีหลัง onSearch (หน้าแม่ส่งค่าล่าสุดที่เลือก ไม่ใช่ URL ที่ยังไม่ตามมา)
  // เปลี่ยนเป็นคำอื่น (ล้างตัวกรอง / ย้อนกลับ / ไปข้างหน้า) → ช่องตาม / เป็นคำเดิม → ไม่ทับ เว้นวรรคท้ายจึงไม่หาย
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    if (value !== text.trim()) setText(value);
  }

  useEffect(() => {
    if (text.trim() === value) return;
    const timer = setTimeout(() => onSearch(text.trim()), delayMs);
    return () => clearTimeout(timer);
  }, [text, value, onSearch, delayMs]);

  // design-system 8.2 #1: ขอบ 2 เงา 2 px px 12 py 6 สูง 40 ไอคอน 16 ตัวอักษร 16 (กัน iOS ซูม)
  return (
    <div className="flex items-center gap-2 rounded-md border-2 border-ink bg-card px-3 py-1.5 shadow-hard-xs focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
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
        className="w-full min-w-0 bg-transparent text-base leading-6 outline-none placeholder:text-ink-muted"
      />
    </div>
  );
}
