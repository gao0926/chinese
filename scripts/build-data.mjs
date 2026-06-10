/**
 * 构建时数据生成：扫描《通用规范汉字表》一级 3500 字，
 * 生成同部首字索引、同音字索引，写入 src/data/generated.json。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import cnchar from 'cnchar';
import poly from 'cnchar-poly';
import radical from 'cnchar-radical';

cnchar.use(poly, radical);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chars = JSON.parse(readFileSync(join(root, 'src/data/common3500.json'), 'utf8'));
// 同音字用全表 8105 字（一级 3500 / 二级 3000 / 三级 1605），避免常用读音组为空
const allChars = JSON.parse(readFileSync(join(root, 'src/data/gsc8105.json'), 'utf8'));

const radicalIndex = {}; // 部首 -> [常用字...]（按笔画数升序）
const pinyinIndex = {};  // 带调拼音 -> [字...]（一级字优先，再按笔画数升序）
const strokeOf = {};
const levelOf = {};

allChars.forEach((ch, i) => {
  levelOf[ch] = i < 3500 ? 1 : i < 6500 ? 2 : 3;
  strokeOf[ch] = cnchar.stroke(ch);
  const raw = String(cnchar.spell(ch, 'poly', 'tone', 'low'));
  for (const py of raw.replace(/[()]/g, '').split('|').filter(Boolean)) {
    (pinyinIndex[py] ??= []).push(ch);
  }
});

for (const ch of chars) {
  const r = cnchar.radical(ch)[0];
  if (r && r.radical) (radicalIndex[r.radical] ??= []).push(ch);
}

const byStroke = (a, b) => (strokeOf[a] || 99) - (strokeOf[b] || 99);
const byLevelThenStroke = (a, b) => (levelOf[a] - levelOf[b]) || byStroke(a, b);
for (const k of Object.keys(radicalIndex)) radicalIndex[k].sort(byStroke);
for (const k of Object.keys(pinyinIndex)) pinyinIndex[k].sort(byLevelThenStroke);

const out = { radicalIndex, pinyinIndex };
writeFileSync(join(root, 'src/data/generated.json'), JSON.stringify(out));
console.log(
  `generated.json: ${Object.keys(radicalIndex).length} radicals (${chars.length} chars), ` +
  `${Object.keys(pinyinIndex).length} pinyins (${allChars.length} chars)`
);
