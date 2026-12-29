import Image from 'next/image';

export type MascotMood = 'happy' | 'worried' | 'shocked' | 'dazed' | 'error' | 'loading';

/** ชื่อหน้าสำหรับ screen reader (ข้อความ UI เป็นไทย) */
const SPOKEN: Record<Exclude<MascotMood, 'loading'>, string> = {
  happy: 'ยิ้ม',
  worried: 'กังวล',
  shocked: 'ตกใจ',
  dazed: 'ตาลอย',
  error: 'โหลดไม่สำเร็จ',
};

/** มาสคอต 92 px (design-system 8.4 #3) ต้นฉบับ SVG อยู่ใน docs/brand */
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
      className="size-[92px] shrink-0"
    >
      {/* alt ว่าง เพราะกล่องนอกบอกชื่อแล้ว / unoptimized: ไฟล์เล็กและขนาดพอดีจออยู่แล้ว */}
      <Image
        src={`/mascot/${mood}.png`}
        alt=""
        width={92}
        height={92}
        unoptimized
        loading="eager"
      />
    </div>
  );
}
