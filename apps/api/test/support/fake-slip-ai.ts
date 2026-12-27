import { type RawSlip, type SlipAi, SlipAiError, type SlipTokens } from '../../src/ai/slip-ai';

/** แทน Claude ใน test เท่านั้น */
export class FakeSlipAi implements Pick<SlipAi, 'read'> {
  calls: { image: Buffer; categories: string[] }[] = [];
  /** ทำงานทุกครั้งที่ถูกเรียก ใช้ค้างการอ่าน เปลี่ยนข้อมูลระหว่างอ่าน หรือโยน SlipAiError */
  answer: (call: number, signal: AbortSignal) => Promise<RawSlip> | RawSlip = () => READABLE_SLIP;

  reset(): void {
    this.calls = [];
    this.answer = () => READABLE_SLIP;
  }

  async read(image: Buffer, categories: string[], signal: AbortSignal) {
    this.calls.push({ image, categories });
    const aborted = new Promise<never>((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new SlipAiError('timeout')));
    });
    const slip = await Promise.race([this.answer(this.calls.length, signal), aborted]);
    const tokens: SlipTokens = { input: 2700, output: 300 };
    return { slip, tokens };
  }
}

export const READABLE_SLIP: RawSlip = {
  isSlip: true,
  amount: '1,250.00',
  day: 1,
  month: 12,
  year: 2569,
  merchant: 'ร้านทดสอบ',
  categoryNumber: 1,
};
