/** คอลัมน์ date ไม่มีเวลา Prisma แทนด้วยเที่ยงคืน UTC ของวันนั้น */
export function toDbDate(date: string): Date;
export function toDbDate(date: string | undefined): Date | undefined;
export function toDbDate(date: string | undefined) {
  return date === undefined ? undefined : new Date(date);
}

export const fromDbDate = (date: Date) => date.toISOString().slice(0, 10);
