export type MascotMood = 'happy' | 'worried' | 'shocked' | 'dazed' | 'error' | 'loading';

/**
 * มาสคอต 92 px (design-system 8.4 #3) — ตอนนี้เป็น placeholder ผู้ใช้ยังวาดไม่เสร็จ
 * ป้ายชื่อหน้า HAPPY … ตาม Stitch (spec v2.39) / วาดเสร็จแล้วเปลี่ยนที่นี่ที่เดียว:
 * next/image จาก /mascot/{mood}.png (PNG โปร่งใส 288 × 288, spec v2.38)
 */
/** ชื่อหน้าสำหรับ screen reader (ข้อความ UI เป็นไทย) */
const SPOKEN: Record<Exclude<MascotMood, 'loading'>, string> = {
  happy: 'ยิ้ม',
  worried: 'กังวล',
  shocked: 'ตกใจ',
  dazed: 'ตาลอย',
  error: 'โหลดไม่สำเร็จ',
};

export function Mascot({ mood }: { mood: MascotMood }) {
  if (mood === 'loading') {
    // skeleton บนพื้นเข้มใช้ blue-600 (design-system 1.6)
    return (
      <div aria-hidden className="size-[92px] shrink-0 animate-pulse rounded-full bg-primary" />
    );
  }
  return (
    <div
      role="img"
      aria-label={`มาสคอต หน้า${SPOKEN[mood]}`}
      data-mood={mood}
      className="relative grid size-[92px] shrink-0 place-items-center"
    >
      <svg aria-hidden viewBox="0 0 92 92" className="absolute inset-0 size-full">
        <circle
          cx="46"
          cy="46"
          r="43"
          strokeWidth="2"
          strokeDasharray="5 4"
          className="fill-ink stroke-paper"
        />
      </svg>
      <span className="relative font-display text-home-fab tracking-wider text-paper uppercase italic">
        {mood}
      </span>
    </div>
  );
}
