import { addAbortSignal, type Readable } from 'node:stream';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { RECEIPT_MAX_BYTES, type ReceiptImageType } from '@expense/shared';
import type { R2Settings } from './r2-settings';

/** อายุ presigned URL (spec ข้อ 9) */
const VIEW_URL_SECONDS = 10 * 60;

const unavailable = () => new ServiceUnavailableException('ที่เก็บรูปใช้งานไม่ได้ชั่วคราว กรุณาลองใหม่ภายหลัง');

/** อ่านไฟล์ที่เก็บไว้ไม่ได้ / image-missing = ไฟล์ไม่มีอยู่แล้ว, storage = R2 ล่ม ช้าเกิน หรือยังไม่ตั้งค่า */
export class StoredFileError extends Error {
  constructor(readonly problem: 'image-missing' | 'storage') {
    super(`Stored image not read: ${problem}`);
  }
}

/** ที่เดียวที่คุยกับ Cloudflare R2 module อื่นห้าม import AWS SDK (ESLint ห้ามไว้) */
export class ReceiptStorage {
  private readonly logger = new Logger(ReceiptStorage.name);
  private readonly client: S3Client | null;

  /** settings = null เมื่อ env ไม่ครบ */
  constructor(private readonly settings: R2Settings | null) {
    this.client = settings && createClient(settings);
  }

  /** เรียกก่อนเริ่มทำงานกับรูป จะได้ไม่เสียแรงตรวจรูปที่เก็บไม่ได้ */
  assertAvailable(): void {
    if (!this.client) throw unavailable();
  }

  /** มีไฟล์ชื่อนี้อยู่แล้วไม่เขียนทับและถือว่าสำเร็จ: คำขอก่อนหน้าของ id เดียวกันส่งไว้แล้ว (spec ข้อ 9) */
  async put(key: string, body: Buffer, contentType: ReceiptImageType): Promise<void> {
    const { client, settings } = this;
    if (!client || !settings) throw unavailable();
    const command = new PutObjectCommand({
      Bucket: settings.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      IfNoneMatch: '*',
    });
    try {
      // SDK ไม่หยุดรอเองถ้า R2 ค้าง
      await client.send(command, { abortSignal: AbortSignal.timeout(settings.timeoutMs) });
    } catch (error) {
      if (statusOf(error) === 412) return;
      this.logger.error(`R2 put failed: ${describe(error)}`);
      throw unavailable();
    }
  }

  /** ใช้ตอนอ่านสลิปที่ไม่ได้อ่านทันทีหลังอัปโหลด / ไม่สำเร็จโยน StoredFileError เสมอ (spec ข้อ 6.1) */
  async get(key: string, signal: AbortSignal): Promise<Buffer> {
    const { client, settings } = this;
    if (!client || !settings) throw new StoredFileError('storage');
    const command = new GetObjectCommand({ Bucket: settings.bucket, Key: key });
    const abortSignal = AbortSignal.any([signal, AbortSignal.timeout(settings.timeoutMs)]);
    try {
      const { Body } = await client.send(command, { abortSignal });
      return await readUpToLimit(Body as Readable, abortSignal);
    } catch (error) {
      this.logger.error(`R2 get failed: ${describe(error)}`);
      // bucket ผิดก็ได้ 404 เหมือนกัน จึงดูชื่อ error
      const isMissing = error instanceof Error && error.name === 'NoSuchKey';
      throw new StoredFileError(isMissing ? 'image-missing' : 'storage');
    }
  }

  /** ผู้เรียกต้องตรวจเจ้าของสลิปก่อน / ห้าม log หรือเก็บ URL ใครมีก็เปิดได้จนหมดอายุ */
  async createViewUrl(key: string): Promise<{ url: string; expiresAt: Date }> {
    const { client, settings } = this;
    if (!client || !settings) throw unavailable();
    // URL เก็บเวลาเป็นวินาที ปัดลงให้ expiresAt ตรงกับเวลาหมดอายุจริง
    const signedAt = Math.floor(Date.now() / 1000) * 1000;
    const command = new GetObjectCommand({
      Bucket: settings.bucket,
      Key: key,
      // รูปต้องไม่ค้างในเบราว์เซอร์หลัง logout (spec ข้อ 9)
      ResponseCacheControl: 'private, no-store',
    });
    try {
      const url = await getSignedUrl(client, command, {
        expiresIn: VIEW_URL_SECONDS,
        signingDate: new Date(signedAt),
      });
      return { url, expiresAt: new Date(signedAt + VIEW_URL_SECONDS * 1000) };
    } catch (error) {
      this.logger.error(`R2 sign failed: ${describe(error)}`);
      throw unavailable();
    }
  }
}

const createClient = ({ endpoint, accessKeyId, secretAccessKey }: R2Settings) =>
  new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
    // ค่าเริ่มต้นของ SDK ใส่ CRC32 ซึ่งเอกสาร R2 ไม่ได้บอกว่ารับกับ PutObject ปกติ (เช็ค 23 Dec 2026)
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

/** abortSignal ของ SDK หยุดได้แค่ก่อนเริ่มได้ไฟล์ ระหว่างอ่านต้องหยุดเอง */
async function readUpToLimit(body: Readable, signal: AbortSignal): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let received = 0;
  for await (const chunk of addAbortSignal(signal, body) as AsyncIterable<Buffer>) {
    received += chunk.length;
    if (received > RECEIPT_MAX_BYTES) throw new RangeError('stored file is over the upload limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function statusOf(error: unknown): number | undefined {
  const metadata = (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata;
  return metadata?.httpStatusCode;
}

/** แค่ชื่อ error กับ HTTP status ข้อความของ SDK อาจมี key, URL ที่เซ็นแล้ว หรือชื่อ account */
const describe = (error: unknown) =>
  [error instanceof Error ? error.name : 'unknown', statusOf(error)].filter(Boolean).join(' ');
