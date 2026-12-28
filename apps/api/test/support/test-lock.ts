import pg from 'pg';

/** เลขประจำของล็อกนี้ ใช้เฉพาะ DB test (ล็อกแยกตาม database จึงไม่ชนกับ database อื่น) */
const TEST_LOCK_KEY = 20261221;

/**
 * DB test ทุกชุดล้างข้อมูลใน expense_test ถ้ารัน 2 ชุดพร้อมกันจะลบข้อมูลของกันและกัน
 * จึงจองล็อกไว้ตลอดการรัน ชุดที่มาทีหลังรอจนชุดแรกจบ / ล็อกหลุดเองเมื่อ connection ปิด แม้ jest จะพัง
 */
export async function acquireTestLock(url: string): Promise<pg.Client> {
  await createDatabaseIfMissing(url);
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const { rows } = await client.query<{ locked: boolean }>(
    'SELECT pg_try_advisory_lock($1) AS locked',
    [TEST_LOCK_KEY],
  );
  if (!rows[0]?.locked) {
    console.warn('DB test อีกชุดกำลังรันอยู่ รอให้จบก่อน (รอได้สูงสุด 10 นาที)');
    await client.query("SET lock_timeout = '10min'");
    await client.query('SELECT pg_advisory_lock($1)', [TEST_LOCK_KEY]);
  }
  return client;
}

/** เครื่องใหม่ยังไม่มี expense_test: ต้องสร้างก่อนจองล็อก เพราะล็อกอยู่ใน database นั้น */
async function createDatabaseIfMissing(url: string): Promise<void> {
  const name = new URL(url).pathname.slice(1);
  const serverUrl = new URL(url);
  serverUrl.pathname = '/postgres';
  const server = new pg.Client({ connectionString: serverUrl.href });
  await server.connect();
  try {
    const { rowCount } = await server.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!rowCount) await server.query(`CREATE DATABASE ${pg.escapeIdentifier(name)}`);
  } finally {
    await server.end();
  }
}
