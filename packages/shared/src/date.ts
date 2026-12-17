export const APP_TIME_ZONE = 'Asia/Bangkok';

const bangkokDateParts = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_TIME_ZONE,
  calendar: 'gregory',
  numberingSystem: 'latn',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * วันที่ปัจจุบันตามเวลาไทย เป็น "YYYY-MM-DD" (spec ข้อ 11)
 * ใช้แทนการอ่านวันที่จาก new Date() ตรงๆ ซึ่งช่วง 00:00–06:59 เวลาไทยจะได้วัน UTC ที่ยังเป็นเมื่อวาน
 */
export function todayInBangkok(now: Date = new Date()): string {
  const parts = Object.fromEntries(
    bangkokDateParts.formatToParts(now).map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
