import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SIGNATURE = '89504e470d0a1a0a';

/** กว้างและสูงจากส่วนหัวของ PNG / path นับจาก apps/web */
export function pngSize(path: string): { width: number; height: number } {
  const file = readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)));
  if (file.toString('hex', 0, 8) !== SIGNATURE) throw new Error(`${path} is not a PNG`);
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20) };
}
