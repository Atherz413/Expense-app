/**
 * พื้นหลัง Home ตาม Stitch (design-system 8.4 #1): ครึ่งบนพื้น navy-950 + จุด halftone เล็ก / แถบเฉียงอยู่ครึ่งล่าง
 * พิกัดในกรอบ 360 × 800 ยืดตามจอมือถือ / desktop ยังใช้ภาพจาก Figma เดิม
 * Stitch ไม่มี frame desktop ของ Home — ยืดลายนี้เต็มจอกว้างจุดจะกลายเป็นวงรี จึงใช้ bg-desktop.svg ต่อ (ผู้ใช้รับ 22 Dec 2026)
 */
export function HomeBackground() {
  return (
    <>
      <svg
        aria-hidden
        viewBox="0 0 360 800"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full md:hidden"
      >
        <defs>
          <pattern id="home-halftone" width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="1.4" className="fill-teal" opacity="0.28" />
          </pattern>
        </defs>
        <rect width="360" height="800" className="fill-ink" />
        <rect x="0" y="20" width="170" height="120" fill="url(#home-halftone)" />
        <polygon points="0,155 360,22 360,95 0,235" className="fill-navy-800" />
        <polygon points="180,0 360,0 360,22 140,80" className="fill-primary" opacity="0.35" />
        <polygon points="0,245 360,115 360,132 0,265" className="fill-primary" opacity="0.45" />
        <rect x="0" y="220" width="140" height="120" fill="url(#home-halftone)" />
        <rect x="190" y="340" width="170" height="220" fill="url(#home-halftone)" />
        <polygon points="0,565 360,440 360,498 0,635" className="fill-primary" opacity="0.55" />
        <polygon points="0,635 360,498 360,545 0,690" className="fill-navy-800" />
        <polygon points="0,675 210,590 225,595 0,688" className="fill-teal" opacity="0.45" />
        <polygon points="0,730 360,585 360,645 0,795" className="fill-primary" opacity="0.55" />
        <rect x="0" y="650" width="220" height="150" fill="url(#home-halftone)" />
      </svg>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 hidden bg-navy-800 bg-[url(/home/bg-desktop.svg)] bg-cover bg-center md:block"
      />
    </>
  );
}
