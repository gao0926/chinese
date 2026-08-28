/**
 * 构建时数据生成，写入 src/data/generated.json：
 *   radicalIndex  部首 -> 常用字（扫《通用规范汉字表》一级 3500 字）
 *   pinyinIndex   带调拼音 -> 字（扫全表 8105 字，一级字优先）
 *   readings      字 -> 读音列表（带调、小写）
 * 另按字写出 public/words/<字>.json = { 读音: [词...] }：词取 cnchar 常用词表，词的逐字读音以 CC-CEDICT 为准
 * （cnchar 自己的多音词注音不准，如「班长」会归到 cháng），CEDICT 没有的词才回退 cnchar
 * CC-CEDICT（CC BY-SA 4.0）首次运行自动下载到 data-src/cedict_ts.u8。
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import cnchar from 'cnchar';
import poly from 'cnchar-poly';
import words from 'cnchar-words';
import radical from 'cnchar-radical';

cnchar.use(poly, words, radical);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chars = JSON.parse(readFileSync(join(root, 'src/data/common3500.json'), 'utf8'));
// 同音字用全表 8105 字（一级 3500 / 二级 3000 / 三级 1605），避免常用读音组为空
const allChars = JSON.parse(readFileSync(join(root, 'src/data/gsc8105.json'), 'utf8'));

/* ── CC-CEDICT ── */
const CEDICT_URL = 'https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz';
const cedictPath = join(root, 'data-src/cedict_ts.u8');
if (!existsSync(cedictPath)) {
  console.log('下载 CC-CEDICT …');
  const gz = await (await fetch(CEDICT_URL)).arrayBuffer();
  writeFileSync(cedictPath, gunzipSync(Buffer.from(gz)));
}

const TONE_MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
/* 'zhang3' -> 'zhǎng'；轻声(5)不标调；'u:' -> 'ü' */
function markTone(syl) {
  const m = syl.toLowerCase().replace('u:', 'ü').match(/^([a-zü]+)([1-5])?$/);
  if (!m) return null;
  const [, base, tone] = m;
  if (!tone || tone === '5') return base;
  const t = +tone - 1;
  const at = (v) => base.replace(v, TONE_MARKS[v][t]);
  if (base.includes('a')) return at('a');
  if (base.includes('e')) return at('e');
  if (base.includes('ou')) return at('o');
  const last = [...base].reverse().find((c) => 'aeiouü'.includes(c));
  return last ? at(last) : base;
}

// 简体词 -> 逐字读音（带调）；同词多条只取第一条
const cedict = new Map();
for (const line of readFileSync(cedictPath, 'utf8').split('\n')) {
  if (!line || line[0] === '#') continue;
  const m = line.match(/^\S+ (\S+) \[([^\]]+)\]/);
  if (!m || cedict.has(m[1])) continue;
  const syls = m[2].split(' ').map(markTone);
  if (syls.every(Boolean) && syls.length === [...m[1]].length) cedict.set(m[1], syls);
}
console.log(`CC-CEDICT: ${cedict.size} 词`);

/* ── 字表扫描 ── */
const radicalIndex = {};
const pinyinIndex = {};
const readings = {};
const wordsByReading = {};
const strokeOf = {};
const levelOf = {};
const stripTone = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
let fixed = 0, fellBack = 0;

allChars.forEach((ch, i) => {
  levelOf[ch] = i < 3500 ? 1 : i < 6500 ? 2 : 3;
  strokeOf[ch] = cnchar.stroke(ch);
  const raw = String(cnchar.spell(ch, 'poly', 'tone', 'low'));
  const rs = raw.replace(/[()]/g, '').split('|').filter(Boolean);
  readings[ch] = rs;
  for (const py of rs) (pinyinIndex[py] ??= []).push(ch);

  const w = cnchar.words(ch) || [];
  const list = Array.isArray(w[0]) ? w.flat() : w;
  if (!list.length) return;
  const groups = {};
  for (const word of list) {
    const idx = [...word].indexOf(ch);
    if (idx < 0) continue;
    let syl = cedict.get(word)?.[idx];
    if (!syl) {
      fellBack++;
      syl = cnchar.spell(word, 'tone', 'low', 'array')[idx];
    }
    // 先按带调精确匹配，再按不带调匹配（轻声、变调），都不中则归默认读音
    let py = rs.find((r) => r === syl)
      || rs.find((r) => stripTone(r) === stripTone(syl || ''))
      || rs[0];
    const cncharPy = cnchar.spell(word, 'tone', 'low', 'array')[idx];
    if (py !== (rs.find((r) => r === cncharPy) || rs[0])) fixed++;
    (groups[py] ??= []).push(word);
  }
  // 短词优先：双字词对孩子最有用，页面每组只展示前几个
  for (const g of Object.values(groups)) g.sort((a, b) => a.length - b.length);
  wordsByReading[ch] = groups;
});

for (const ch of chars) {
  const r = cnchar.radical(ch)[0];
  if (r && r.radical) (radicalIndex[r.radical] ??= []).push(ch);
}

const byStroke = (a, b) => (strokeOf[a] || 99) - (strokeOf[b] || 99);
const byLevelThenStroke = (a, b) => (levelOf[a] - levelOf[b]) || byStroke(a, b);
for (const k of Object.keys(radicalIndex)) radicalIndex[k].sort(byStroke);
for (const k of Object.keys(pinyinIndex)) pinyinIndex[k].sort(byLevelThenStroke);

// 组词量大（约 700KB），不进 bundle：按字拆成 public/words/<字>.json 按需加载（同笔画数据的做法）
const wordsDir = join(root, 'public/words');
rmSync(wordsDir, { recursive: true, force: true });
mkdirSync(wordsDir, { recursive: true });
for (const [ch, groups] of Object.entries(wordsByReading)) {
  writeFileSync(join(wordsDir, `${ch}.json`), JSON.stringify(groups));
}
const out = { radicalIndex, pinyinIndex, readings };
writeFileSync(join(root, 'src/data/generated.json'), JSON.stringify(out));
console.log(
  `generated.json: ${Object.keys(radicalIndex).length} radicals (${chars.length} chars), ` +
  `${Object.keys(pinyinIndex).length} pinyins, ${Object.keys(wordsByReading).length} chars with words ` +
  `(CEDICT 修正 ${fixed} 个词的归组，${fellBack} 个词回退 cnchar 注音)`
);
