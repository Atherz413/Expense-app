/**
 * ตั้งเวลาเริ่มของ Date (เวลาเดินต่อตามจริง) ("วันนี้" / เดือนปัจจุบัน) timer อื่นยังเดินจริง ไม่งั้น connection ของ DB และ HTTP ค้าง
 * เช่น freezeDate('2026-12-21T05:00:00Z') = 12:00 ของ 21 Dec 2026 เวลาไทย
 */
export function freezeDate(instant: string) {
  jest.useFakeTimers({
    now: new Date(instant),
    // เวลายังเดินต่อจากจุดที่ตรึง createdAt ของแถวที่บันทึกทีหลังจึงใหม่กว่า
    advanceTimers: true,
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
}

export const unfreezeDate = () => jest.useRealTimers();
