import { cn } from '@/lib/utils';

export type MascotMood = 'happy' | 'worried' | 'shocked' | 'dazed' | 'error' | 'loading';

/** ชื่อหน้าบน placeholder เพื่อตรวจตอนเปิดแอปจริงว่าหน้าเปลี่ยนตามยอดถูก (spec v2.38) */
const MOOD_LABEL: Record<Exclude<MascotMood, 'loading'>, string> = {
  happy: 'ยิ้ม',
  worried: 'กังวล',
  shocked: 'ตกใจ',
  dazed: 'ตาลอย',
  error: 'error',
};

/**
 * มาสคอต 96 px (design-system 1.6) — ตอนนี้เป็น placeholder เพราะผู้ใช้ยังวาดไม่เสร็จ
 * วาดเสร็จแล้วเปลี่ยนที่นี่ที่เดียว: next/image จาก /mascot/{mood}.png (PNG โปร่งใส 288×288, spec v2.38)
 */
export function Mascot({ mood }: { mood: MascotMood }) {
  if (mood === 'loading') {
    // skeleton บนพื้นเข้มใช้ blue-600 (design-system 1.6, 5.4 #1)
    return <div aria-hidden className="size-24 shrink-0 animate-pulse rounded-full bg-primary" />;
  }
  return (
    <div
      role="img"
      aria-label={`มาสคอต หน้า${MOOD_LABEL[mood]}`}
      data-mood={mood}
      className={cn(
        'grid size-24 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-paper',
      )}
    >
      <span className="font-heading text-lg leading-none font-semibold text-paper">
        {MOOD_LABEL[mood]}
      </span>
    </div>
  );
}
