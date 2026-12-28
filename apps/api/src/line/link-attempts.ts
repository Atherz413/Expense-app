import { ExpiringMap } from '../common/expiring-map';

const MAX_FAILURES = 5;
const WAIT_MS = 10 * 60_000;
const MAX_ACCOUNTS = 10_000;

/** กันเดารหัส 6 หลักผ่านแชท นับแยกต่อบัญชี LINE (spec ข้อ 10 F2) */
export class LinkAttempts {
  private readonly counts = new ExpiringMap<number>({ maxSize: MAX_ACCOUNTS, ttlMs: WAIT_MS });

  /**
   * นับก่อนตรวจรหัส ส่งมาพร้อมกันหลายข้อความจึงเดาเกินไม่ได้
   * wait = เกินแล้ว บอกผู้ใช้ 1 ครั้ง / ignore = บอกไปแล้ว ไม่ต้องตอบ
   */
  start(lineUserId: string): 'check' | 'wait' | 'ignore' {
    const count = this.counts.get(lineUserId) ?? 0;
    if (count > MAX_FAILURES) return 'ignore';
    this.counts.set(lineUserId, count + 1);
    return count < MAX_FAILURES ? 'check' : 'wait';
  }

  /** ตรวจไม่ได้เพราะระบบล้ม ไม่ใช่ความผิดของผู้ใช้ */
  undo(lineUserId: string): void {
    const count = this.counts.get(lineUserId);
    if (count) this.counts.set(lineUserId, count - 1);
  }

  clear(lineUserId: string): void {
    this.counts.delete(lineUserId);
  }
}
