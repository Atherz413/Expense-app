/** Map ใน memory ที่ไม่โตไม่จำกัด: ค่ามีอายุ และเต็มแล้วทิ้งค่าที่เก่าสุด / หายเมื่อ api เริ่มใหม่ */
export class ExpiringMap<Value> {
  /** Map เรียงตามลำดับที่ใส่ และทุกค่ามีอายุเท่ากัน ตัวแรกจึงหมดอายุก่อนเสมอ */
  private readonly entries = new Map<string, { value: Value; expiresAt: number }>();

  constructor(private readonly options: { maxSize: number; ttlMs: number }) {}

  get size(): number {
    return this.entries.size;
  }

  get(key: string): Value | undefined {
    const entry = this.entries.get(key);
    return entry && entry.expiresAt > Date.now() ? entry.value : undefined;
  }

  /** ใส่ซ้ำ = เริ่มนับอายุใหม่ */
  set(key: string, value: Value): void {
    const now = Date.now();
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt: now + this.options.ttlMs });
    for (const [oldKey, entry] of this.entries) {
      if (entry.expiresAt > now && this.entries.size <= this.options.maxSize) break;
      this.entries.delete(oldKey);
    }
  }

  delete(key: string): void {
    this.entries.delete(key);
  }
}
