import cnchar from 'cnchar';
import poly from 'cnchar-poly';
import words from 'cnchar-words';
import radical from 'cnchar-radical';
import order from 'cnchar-order';
import generated from '../data/generated.json';
import { radicalName } from '../data/radicalNames';
import { similarMap } from '../data/similarGroups';

cnchar.use(poly, words, radical, order);

const { radicalIndex, pinyinIndex } = generated;

export const isHanzi = (ch) => !!ch && /[一-鿿]/.test(ch);

export function strokeNamesOf(ch) {
  try {
    const r = cnchar.stroke(ch, 'order', 'name');
    return ((r && r[0]) || []).map((n) => String(n).split('|')[0]);
  } catch {
    return [];
  }
}

/* 一个字的全部信息（同步，笔画动画数据除外） */
export function analyze(ch) {
  let pinyins = [];
  try {
    const raw = String(cnchar.spell(ch, 'poly', 'tone', 'low'));
    pinyins = raw.replace(/[()]/g, '').split('|').filter(Boolean);
  } catch { /* 拼音缺失时下方各组显示空状态 */ }

  let strokeCount = 0;
  try { strokeCount = cnchar.stroke(ch) || 0; } catch { /* 同上 */ }

  let radicalChar = '', struct = '';
  try {
    const r = cnchar.radical(ch)[0] || {};
    radicalChar = r.radical || '';
    struct = (r.struct || '').replace(/结构$/, '');
  } catch { /* 同上 */ }

  let allWords = [];
  try {
    const w = cnchar.words(ch) || [];
    allWords = Array.isArray(w[0]) ? w.flat() : w;
  } catch { /* 同上 */ }

  // 组词按读音分组：用整词注音判断目标字在词中的读音
  const wordGroups = pinyins.map((py) => ({ py, words: [] }));
  for (const word of allWords) {
    let target = wordGroups[0];
    try {
      const arr = cnchar.spell(word, 'tone', 'low', 'array');
      const i = word.indexOf(ch);
      if (i >= 0) target = wordGroups.find((g) => g.py === arr[i]) || target;
    } catch { /* 落到默认读音组 */ }
    if (target) target.words.push(word);
  }

  const homophones = pinyins.map((py) => ({
    py,
    chars: (pinyinIndex[py] || []).filter((c) => c !== ch),
  }));

  return {
    char: ch,
    pinyins,
    strokeCount,
    radical: radicalChar,
    radicalName: radicalChar ? radicalName(radicalChar) : '',
    struct,
    wordGroups,
    homophones,
    similar: similarMap[ch] || [],
    sameRadical: (radicalIndex[radicalChar] || []).filter((c) => c !== ch),
    firstWord: allWords.find((w) => w.length >= 2 && w.includes(ch)) || null,
  };
}
