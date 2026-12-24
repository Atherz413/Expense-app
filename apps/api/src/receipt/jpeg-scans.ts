const END_OF_IMAGE = 0xd9;
const START_OF_SCAN = 0xda;
/** marker ที่ไม่มีความยาวตามหลัง: RST0–RST7 และ SOI */
const isBare = (marker: number) => marker >= 0xd0 && marker <= 0xd8;
/** SOF0–SOF15 ยกเว้น DHT, JPG, DAC ที่ใช้เลขช่วงเดียวกัน */
const isFrame = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
/** SOF2, 6, 10, 14 */
const isProgressiveFrame = (marker: number) => isFrame(marker) && (marker & 3) === 2;

export type JpegScans = {
  count: number;
  /** ตัวอ่านต้องเก็บทั้งภาพไว้ใน memory: progressive หรือแบ่งข้อมูลสีไว้หลาย scan */
  needsWholeImage: boolean;
};

/**
 * อ่าน scan ของ JPEG จาก marker โดยไม่แตกรูป (spec ข้อ 10 F1)
 * ข้าม byte แบบเดียวกับ libjpeg ไม่งั้นไฟล์ที่ทำขึ้นจะซ่อน scan จากเราแต่ตัวอ่านจริงยังเห็น
 * segment อื่นข้ามทั้งก้อน จึงไม่นับ thumbnail ใน EXIF / หยุดที่ท้ายภาพแรก
 */
export function readJpegScans(image: Buffer): JpegScans {
  let count = 0;
  let progressive = false;
  let split = false;
  let components = 0;
  let at = 0;
  while (at < image.length) {
    if (image[at++] !== 0xff) continue;
    while (image[at] === 0xff) at++;
    const marker = image[at++];
    if (marker === undefined || marker === END_OF_IMAGE) break;
    // ต่ำกว่า 0xC0 รวม 0x00 (byte 0xFF ในข้อมูลภาพ): libjpeg ไม่อ่านความยาว
    if (marker < 0xc0 || isBare(marker)) continue;
    if (isFrame(marker)) {
      progressive ||= isProgressiveFrame(marker);
      components = Math.max(components, image[at + 7] ?? 0);
    }
    if (marker === START_OF_SCAN) {
      count++;
      split ||= (image[at + 2] ?? 0) < components;
    }
    if (at + 2 <= image.length) at += Math.max(2, image.readUInt16BE(at));
  }
  return { count, needsWholeImage: progressive || split || count > 1 };
}
