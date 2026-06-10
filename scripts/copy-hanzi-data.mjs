/**
 * 把 hanzi-writer-data 的按字笔画 JSON 同步到 public/hanzi-data/，
 * 由站点自托管，替代 jsDelivr CDN（大陆访问不稳定）。
 */
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules/hanzi-writer-data');
const dest = join(root, 'public/hanzi-data');

if (!existsSync(src)) {
  console.error('hanzi-writer-data not installed');
  process.exit(1);
}

// 已同步且数量一致则跳过（节省本地反复构建时间）
const count = (dir) => readdirSync(dir).filter((f) => f.endsWith('.json')).length;
if (existsSync(dest) && count(dest) >= count(src) - 2) {
  console.log('hanzi-data already in sync, skip copy');
  process.exit(0);
}

mkdirSync(dest, { recursive: true });
for (const f of readdirSync(src)) {
  if (f.endsWith('.json') && f !== 'package.json') {
    cpSync(join(src, f), join(dest, f));
  }
}
console.log(`copied ${count(dest)} char data files to public/hanzi-data`);
