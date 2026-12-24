import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import type { ReceiptImageType } from '@expense/shared';
import type { R2Settings } from './r2-settings';

/** อายุ presigned URL (spec ข้อ 9) */
const VIEW_URL_SECONDS = 10 * 60;

const unavailable = () => new ServiceUnavailableException('ที่เก็บรูปใช้งานไม่ได้ชั่วคราว กรุณาลองใหม่ภายหลัง');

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

  /** ผู้เรียกต้องตรวจเจ้าของสลิปก่อน / ห้าม log หรือเก็บ URL ใครมีก็เปิดได้จนหมดอายุ */
  async createViewUrl(key: string): Promise<{ url: string; expiresAt: Date }> {
    const { client, settings } = this;
    if (!client || !settings) throw unavailable();
    // URL เก็บเวลาเป็นวินาที ปัดลงให้ expiresAt ตรงกับเวลาหมดอายุจริง
    const signedAt = Math.floor(Date.now() / 1000) * 1000;
    const command = new GetObjectCommand({ Bucket: settings.bucket, Key: key });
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

function statusOf(error: unknown): number | undefined {
  const metadata = (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata;
  return metadata?.httpStatusCode;
}

/** แค่ชื่อ error กับ HTTP status ข้อความของ SDK อาจมี key, URL ที่เซ็นแล้ว หรือชื่อ account */
const describe = (error: unknown) =>
  [error instanceof Error ? error.name : 'unknown', statusOf(error)].filter(Boolean).join(' ');
