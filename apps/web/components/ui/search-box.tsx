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
  // คำที่ส่งไปค้นแล้วแต่ URL ยังไม่เปลี่ยนตาม (router.replace ไม่ได้เปลี่ยนทันที)
  const [sent, setSent] = useState<string[]>([]);
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    const ours = sent.indexOf(value);
    if (ours >= 0) {
      // URL ตามคำที่เราค้นเองมาทัน → ไม่ทับข้อความที่พิมพ์ต่อหรือเว้นวรรคท้าย
      setSent(sent.slice(ours + 1));
    } else {
      // URL เปลี่ยนจากที่อื่น (ล้างตัวกรอง / ย้อนกลับ / ไปข้างหน้า) → ช่องค้นหาตาม URL
      setSent([]);
      setText(value);
    }
  }

  useEffect(() => {
    const q = text.trim();
    // ส่งไปแล้วกำลังรอ URL → ไม่ส่งซ้ำ (onSearch เป็นฟังก์ชันใหม่ทุก render)
    if (q === value || sent.at(-1) === q) return;
    const timer = setTimeout(() => {
      setSent((list) => [...list, q]);
      onSearch(q);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [text, value, sent, onSearch, delayMs]);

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
