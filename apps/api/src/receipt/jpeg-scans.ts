const END_OF_IMAGE = 0xd9;
const START_OF_SCAN = 0xda;
/** marker ที่ไม่มีความยาวตามหลัง: RST0–RST7 และ SOI */
const isBare = (marker: number) => marker >= 0xd0 && marker <= 0xd8;

/**
 * นับ scan ของ JPEG จาก marker โดยไม่แตกรูป (spec ข้อ 10 F1)
 * ข้าม byte แบบเดียวกับ libjpeg ไม่งั้นไฟล์ที่ทำขึ้นจะซ่อน scan จากเราแต่ตัวอ่านจริงยังเห็น
 * segment อื่นข้ามทั้งก้อน จึงไม่นับ thumbnail ใน EXIF / หยุดที่ท้ายภาพแรก
 */
export function countJpegScans(image: Buffer): number {
  let scans = 0;
  let at = 0;
  while (at < image.length) {
    if (image[at++] !== 0xff) continue;
    while (image[at] === 0xff) at++;
    const marker = image[at++];
    if (marker === undefined || marker === END_OF_IMAGE) break;
    // ต่ำกว่า 0xC0 รวม 0x00 (byte 0xFF ในข้อมูลภาพ): libjpeg ไม่อ่านความยาว
    if (marker < 0xc0 || isBare(marker)) continue;
    if (marker === START_OF_SCAN) scans++;
    if (at + 2 <= image.length) at += Math.max(2, image.readUInt16BE(at));
  }
  return scans;
}
