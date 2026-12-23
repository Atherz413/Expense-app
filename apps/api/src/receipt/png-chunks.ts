const SIGNATURE_BYTES = 8;
/** ความยาว 4 + ชื่อ 4 + checksum 4 */
const CHUNK_OVERHEAD = 12;
/** ที่ต้องใช้วาดรูป และ eXIf ที่บอกว่าต้องหมุน */
const NEEDED = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'eXIf']);

/**
 * สำเนา PNG ที่มีเฉพาะ chunk ที่จำเป็น / null = ความยาว chunk ผิดหรือไฟล์ขาด (spec ข้อ 9)
 * chunk อื่น เช่น zTXt, iTXt, iCCP บีบอัดได้ ไฟล์เล็กจึงแตกเป็นหลาย GB ตั้งแต่ตอนอ่านขนาดรูป
 */
export function imageChunksOnly(png: Buffer): Buffer | null {
  const copy = Buffer.allocUnsafe(png.length);
  let copied = png.copy(copy, 0, 0, SIGNATURE_BYTES);
  let at = SIGNATURE_BYTES;
  while (at + CHUNK_OVERHEAD <= png.length) {
    const end = at + CHUNK_OVERHEAD + png.readUInt32BE(at);
    if (end > png.length) return null;
    const type = png.toString('latin1', at + 4, at + 8);
    if (NEEDED.has(type)) copied += png.copy(copy, copied, at, end);
    if (type === 'IEND') return copy.subarray(0, copied);
    at = end;
  }
  return null;
}
