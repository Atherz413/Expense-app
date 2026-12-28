import { ServiceUnavailableException } from '@nestjs/common';
import { type ReceiptStorage, StoredFileError } from '../../src/storage/receipt-storage';

/** แทน R2 ใน test เท่านั้น จำพฤติกรรมที่ api พึ่งพา: ไม่เขียนทับไฟล์ที่มีอยู่ */
export class FakeReceiptStorage implements Pick<
  ReceiptStorage,
  'assertAvailable' | 'put' | 'get' | 'createViewUrl'
> {
  readonly files = new Map<string, { body: Buffer; contentType: string }>();
  putCalls = 0;
  getCalls = 0;
  signedKeys: string[] = [];
  /** 'unconfigured' = env ไม่ครบ / 'down' = R2 ล่ม */
  state: 'ok' | 'unconfigured' | 'down' = 'ok';
  /** ทำงานหลังได้ไฟล์แล้วก่อนตอบกลับ ใช้ค้างคำขอหรือเปลี่ยนข้อมูลระหว่างรอ R2 */
  afterPut: () => Promise<void> = () => Promise.resolve();

  reset(): void {
    this.files.clear();
    this.putCalls = 0;
    this.getCalls = 0;
    this.signedKeys = [];
    this.state = 'ok';
    this.afterPut = () => Promise.resolve();
  }

  assertAvailable(): void {
    if (this.state === 'unconfigured') throw unavailable();
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    this.putCalls += 1;
    if (this.state !== 'ok') throw unavailable();
    if (!this.files.has(key)) this.files.set(key, { body, contentType });
    await this.afterPut();
  }

  get(key: string): Promise<Buffer> {
    this.getCalls += 1;
    if (this.state !== 'ok') return Promise.reject(new StoredFileError('storage'));
    const file = this.files.get(key);
    return file ? Promise.resolve(file.body) : Promise.reject(new StoredFileError('image-missing'));
  }

  createViewUrl(key: string): Promise<{ url: string; expiresAt: Date }> {
    this.signedKeys.push(key);
    if (this.state !== 'ok') return Promise.reject(unavailable());
    return Promise.resolve({
      url: `https://r2.test/${key}?X-Amz-Signature=fake`,
      expiresAt: new Date(Date.now() + 600_000),
    });
  }
}

const unavailable = () => new ServiceUnavailableException('ที่เก็บรูปใช้งานไม่ได้ชั่วคราว');
