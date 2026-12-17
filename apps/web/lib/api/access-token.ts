import { z } from 'zod';

const EXPIRES_SOON_MS = 30_000;

const responseSchema = z.object({
  accessToken: z.string(),
  accessTokenExpiresAt: z.iso.datetime(),
});

/** session จบแล้ว ต้อง login ใหม่ (ต่างจาก server มีปัญหาชั่วคราว) */
export class SessionEndedError extends Error {}

let current: z.infer<typeof responseSchema> | null = null;
let pending: Promise<string> | null = null;

/** เก็บไว้ในหน่วยความจำเท่านั้น ไม่ลง localStorage */
export function getAccessToken(): Promise<string> {
  const isFresh =
    current && new Date(current.accessTokenExpiresAt).getTime() - Date.now() > EXPIRES_SOON_MS;
  return current && isFresh ? Promise.resolve(current.accessToken) : load('GET');
}

export function renewAccessToken(): Promise<string> {
  return load('POST');
}

/** คำขอที่มาพร้อมกันใช้ผลเดียวกัน ไม่ refresh ซ้ำ */
function load(method: 'GET' | 'POST'): Promise<string> {
  pending ??= request(method).finally(() => {
    pending = null;
  });
  return pending;
}

async function request(method: 'GET' | 'POST'): Promise<string> {
  const response = await fetch('/api/session', { method, cache: 'no-store' });
  if (response.status === 401) throw new SessionEndedError();
  if (!response.ok) throw new Error(`Session request failed: ${response.status}`);
  current = responseSchema.parse(await response.json());
  return current.accessToken;
}
