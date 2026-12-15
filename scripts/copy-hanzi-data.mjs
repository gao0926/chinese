// 对照已锁定的词库快照与 npm lockfile 中的笔画包，按内容修复缺失或损坏的文件。
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(join(root, name));
const lock = JSON.parse(read('data-src/dictionary-lock.json'));
const archive = read('data-src/word-groups.json.gz');
for (const [data, expected] of [[archive, lock.words], [read('src/data/generated.json'), lock.index]]) {
  if (createHash('sha256').update(data).digest('hex') !== expected) {
    throw new Error('词库快照与摘要不一致，请恢复配套文件或运行 npm run build-data');
  }
}
const words = JSON.parse(gunzipSync(archive));
if (Object.keys(words).length !== lock.count) throw new Error('词库清单不完整');

function sync(dir, files, getBytes) {
  const out = join(root, 'public', dir);
  mkdirSync(out, { recursive: true });
  let replaced = 0;
  for (const name of files) {
    const path = join(out, name);
    const bytes = getBytes(name);
    if (existsSync(path) && readFileSync(path).equals(bytes)) continue;
    writeFileSync(path, bytes);
    replaced++;
  }
  // 仅清理两个自动生成目录中已退出清单的单字 JSON，保留其他文件。
  const expected = new Set(files);
  for (const file of readdirSync(out, { withFileTypes: true })) {
    if (file.isFile() && /^\p{Unified_Ideograph}\.json$/u.test(file.name) && !expected.has(file.name)) {
      unlinkSync(join(out, file.name));
    }
  }
  console.log(dir, files.length, '个资源，更新', replaced, '个');
}

sync('words', Object.keys(words).map((c) => c + '.json'),
  (name) => Buffer.from(JSON.stringify(words[name.slice(0, -5)])));
const src = 'node_modules/hanzi-writer-data';
const names = readdirSync(join(root, src)).filter((f) => f.endsWith('.json') && f !== 'package.json');
sync('hanzi-data', names, (name) => read(join(src, name)));
