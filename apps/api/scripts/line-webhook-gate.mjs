/* global AbortSignal, Buffer, console, fetch, process */
/**
 * ด่านหน้า api ตอนทดสอบกับ LINE จริงในเครื่อง: tunnel ชี้มาที่นี่ ไม่ชี้ไป api ตรงๆ
 * ผ่านเฉพาะ POST /line/webhook ที่เหลือ (login, Swagger ฯลฯ) ไม่ออกอินเทอร์เน็ต
 *
 * ใช้: node apps/api/scripts/line-webhook-gate.mjs
 * แล้ว: cloudflared tunnel --url http://127.0.0.1:4100
 */
import { createServer } from 'node:http';

const PORT = Number(process.env.GATE_PORT ?? 4100);
const API_URL = process.env.GATE_API_URL ?? 'http://127.0.0.1:4000';
const WEBHOOK = '/line/webhook';
/** เท่ากับที่ api รับ */
const MAX_BODY_BYTES = 100 * 1024;
const FORWARDED_HEADERS = ['content-type', 'x-line-signature'];
const TIMEOUT_MS = 10_000;

const server = createServer(async (req, res) => {
  const status = await handle(req).catch(() => 502);
  // ปิดสายเมื่อไม่ผ่าน จะได้ไม่ต้องรับ body ที่เหลือ
  if (status !== 200) res.setHeader('connection', 'close');
  res.writeHead(status).end();
  // ไม่ log path หรือ header เพราะใครก็ส่งอะไรมาก็ได้
  console.log(`${new Date().toISOString()} ${status}`);
});

async function handle(req) {
  // เทียบค่าดิบทั้งเส้น ไม่แปลงก่อน จึงไม่มีช่องให้ // .. หรือ %2F
  if (req.method !== 'POST' || req.url !== WEBHOOK) return 404;
  const body = await readBody(req);
  if (!body) return 413;
  const headers = Object.fromEntries(
    FORWARDED_HEADERS.flatMap((name) => (req.headers[name] ? [[name, req.headers[name]]] : [])),
  );
  const response = await fetch(`${API_URL}${WEBHOOK}`, {
    method: 'POST',
    headers,
    body,
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  await response.body?.cancel();
  return response.status;
}

/** null = ใหญ่เกิน */
async function readBody(req) {
  if (Number(req.headers['content-length'] ?? 0) > MAX_BODY_BYTES) return null;
  const chunks = [];
  let size = 0;
  // ไม่ใช้ for await เพราะออกกลางทางแล้วสายถูกตัดก่อนได้ตอบ 413
  return new Promise((resolve, reject) => {
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) resolve(null);
      else chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

server.requestTimeout = TIMEOUT_MS;
server.headersTimeout = TIMEOUT_MS;
server.maxConnections = 50;
// ฟังเฉพาะในเครื่อง เครื่องอื่นใน Wi-Fi เข้าไม่ได้
server.listen(PORT, '127.0.0.1', () => {
  console.log(`LINE webhook gate on 127.0.0.1:${server.address().port}`);
});
