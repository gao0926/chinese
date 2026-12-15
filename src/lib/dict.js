import { teachingFor } from '../data/teaching';
import { fetchWithin } from './fetch';
import cnchar from 'cnchar';
import radical from 'cnchar-radical';
import order from 'cnchar-order';
import generated from '../data/generated.json';
import { radicalName } from '../data/radicalNames';
import { similarMap } from '../data/similarGroups';

// 读音在构建时预生成（scripts/build-data.mjs），组词按 CC-CEDICT 读音归组后按字拆在 public/words/ 下按需加载，
// 运行时不再带 cnchar-poly/words
cnchar.use(radical, order);

const { radicalIndex, pinyinIndex, readings } = generated;

export const isHanzi = (ch) => typeof ch === 'string' && /^\p{Unified_Ideograph}$/u.test(ch);

export function strokeNamesOf(ch) {
  try {
    const r = cnchar.stroke(ch, 'order', 'name');
    return ((r && r[0]) || []).map((n) => String(n).split('|')[0]);
  } catch {
    return [];
  }
}

/* 一个字的全部信息（同步；组词与笔画动画数据另行异步加载） */
export function analyze(ch, volume) {
  const teaching = teachingFor(ch, volume);
  let pinyins = readings[ch] || [];
  if (!pinyins.length && ch.length === 1) {
    // 8105 字以外的字：只能给 cnchar 的默认读音
    try { pinyins = [String(cnchar.spell(ch, 'tone', 'low'))].filter((p) => /^\p{Script=Latin}+$/u.test(p)); } catch { /* 无读音 */ }
  }

  if (teaching.py) pinyins = [teaching.py, ...pinyins.filter((p) => p !== teaching.py)];

  let strokeCount = 0;
  try { strokeCount = cnchar.stroke(ch) || 0; } catch { /* 缺数据时下方显示空状态 */ }

  let radicalChar = '', struct = '';
  try {
    const r = cnchar.radical(ch)[0] || {};
    radicalChar = r.radical || '';
    struct = (r.struct || '').replace(/结构$/, '');
  } catch { /* 同上 */ }

  const homophones = pinyins.map((py) => ({
    py,
    chars: (pinyinIndex[py] || []).filter((c) => c !== ch),
  }));

  return {
    char: ch,
    teaching,
    pinyins,
    strokeCount,
    radical: radicalChar,
    radicalName: radicalChar ? radicalName(radicalChar) : '',
    struct,
    wordGroups: pinyins.map((py) => ({ py, words: [] })),
    firstWord: null,
    homophones,
    similar: similarMap[ch] || [],
    sameRadical: (radicalIndex[radicalChar] || []).filter((c) => c !== ch),
  };
}

/* ── 拼音查字 ── */
const TONE_OF = [['āēīōūǖ', 1], ['áéíóúǘń', 2], ['ǎěǐǒǔǚň', 3], ['àèìòùǜǹ', 4]];
const toneOf = (py) => TONE_OF.find(([marks]) => [...py].some((c) => marks.includes(c)))?.[1] ?? 5;
// 去调、ü 记作 v：'lǜ' -> 'lv'，'shuāng' -> 'shuang'
const plainOf = (py) => py.replace(/[üǖǘǚǜ]/g, 'v').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let plainIndex = null; // 'shuang' -> [{ py: 'shuāng', tone: 1, chars }, ...] 按声调排
export const isPinyinQuery = (s) => /^(?:[a-zü]|u:)+[1-5]?$/i.test(s.trim());
export function pinyinLookup(query) {
  if (!plainIndex) {
    plainIndex = new Map();
    for (const [py, chars] of Object.entries(pinyinIndex)) {
      const key = plainOf(py);
      if (!plainIndex.has(key)) plainIndex.set(key, []);
      plainIndex.get(key).push({ py, tone: toneOf(py), chars });
    }
    for (const list of plainIndex.values()) list.sort((a, b) => a.tone - b.tone);
  }
  const m = query.trim().toLowerCase().replace(/ü|u:/g, 'v').match(/^([a-z]+)([1-5])?$/);
  if (!m) return [];
  const list = plainIndex.get(m[1]) || [];
  return m[2] ? list.filter((g) => g.tone === +m[2]) : list;
}

const wordsCache = new Map(); // 字 -> Promise<{读音: [词]}>
export function loadWords(ch) {
  if (!wordsCache.has(ch)) {
    const p = fetchWithin(`/words/${encodeURIComponent(ch)}.json`, (r) => {
      if (r.ok) return r.json();
      if (r.status === 404) return {};
      throw new Error(`words http ${r.status}`);
    }, 3000)
      // 网络抖动不能永久缓存成「无组词」：清掉缓存，下次再试
      .catch(() => { wordsCache.delete(ch); return {}; });
    wordsCache.set(ch, p);
  }
  return wordsCache.get(ch);
}

/* 把异步拿到的组词并进 analyze() 的结果 */
export function withWords(info, grouped) {
  const wordGroups = info.pinyins.map((py, i) => {
    const words = new Set((grouped[py] || []).filter((w) => w.includes(info.char)));
    const example = info.teaching.word;
    if (example) words.delete(example);
    return { py, words: i === 0 && example ? [example, ...words] : [...words] };
  });
  const firstWord = wordGroups[0]?.words.find((w) => w.length >= 2 && w.includes(info.char));
  return { ...info, wordGroups, firstWord };
}

// 多音字只读完整例词，用位置指明目标字，避免孤立单字被合成器读成另一个音。
export async function dictationPrompt(ch, volume) {
  const { word } = teachingFor(ch, volume);
  const example = word || withWords(analyze(ch, volume), await loadWords(ch)).firstWord;
  if (!example) return `请写：${ch}`;
  const position = [...example].indexOf(ch) + 1;
  return `${example}。请写第${position}个字。${example}。`;
}
