/**
 * 构建时数据生成，写入 src/data/generated.json：
 *   radicalIndex  部首 -> 常用字（扫《通用规范汉字表》一级 3500 字）
 *   pinyinIndex   带调拼音 -> 字（扫全表 8105 字，一级字优先）
 *   readings      字 -> 读音列表（带调、小写）
 * 另按字写出 public/words/<字>.json = { 读音: [词...] }：词取 cnchar 常用词表，词的逐字读音以 CC-CEDICT 为准
 * （cnchar 自己的多音词注音不准，如「班长」会归到 cháng），CEDICT 没有的词才回退 cnchar
 * CC-CEDICT（CC BY-SA 4.0）首次运行自动下载到 data-src/cedict_ts.u8。
 */
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import cnchar from 'cnchar';
import poly from 'cnchar-poly';
import words from 'cnchar-words';
import radical from 'cnchar-radical';

cnchar.use(poly, words, radical);

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/* predev/prebuild 每次都跑到这里：输入没变就跳过全量重建（CEDICT + jieba 解析要好几秒）。FORCE=1 强制重建 */
{
  const mtime = (p) => (existsSync(p) ? statSync(p).mtimeMs : 0);
  const out = mtime(join(root, 'src/data/generated.json'));
  const inputs = [
    fileURLToPath(import.meta.url),
    join(root, 'src/data/common3500.json'),
    join(root, 'src/data/gsc8105.json'),
    join(root, 'data-src/cedict_ts.u8'),
    join(root, 'data-src/jieba-dict.txt'),
  ].map(mtime);
  if (!process.env.FORCE && out > 0 && existsSync(join(root, 'public/words/好.json')) && inputs.every((t) => t < out)) {
    console.log('generated.json 与 public/words 已是最新，跳过重建（FORCE=1 可强制）');
    process.exit(0);
  }
}
const chars = JSON.parse(readFileSync(join(root, 'src/data/common3500.json'), 'utf8'));
// 同音字用全表 8105 字（一级 3500 / 二级 3000 / 三级 1605），避免常用读音组为空
const allChars = JSON.parse(readFileSync(join(root, 'src/data/gsc8105.json'), 'utf8'));

/* 下载出错时绝不能把 404/429 的错误页写进缓存文件（existsSync 会让坏文件永远被复用） */
async function download(url) {
  console.log(`下载 ${url} …`);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`下载失败 HTTP ${r.status}：${url}`);
  return Buffer.from(await r.arrayBuffer());
}

/* ── CC-CEDICT ── */
const CEDICT_URL = 'https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz';
const cedictPath = join(root, 'data-src/cedict_ts.u8');
if (!existsSync(cedictPath)) {
  writeFileSync(cedictPath, gunzipSync(await download(CEDICT_URL)));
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

// 简体词 -> { syls: 逐字读音（带调）, ok: 适合给孩子当组词 }；同词多条只取第一条
// ok = 非专有名词（CEDICT 专名的拼音首字母大写）且释义无粗俗/贬损标记
const VULGAR = /vulgar|obscen|derog|curse|swear|abusive|fuck|shit|bastard/i;
const cedict = new Map();
for (const line of readFileSync(cedictPath, 'utf8').split('\n')) {
  if (!line || line[0] === '#') continue;
  const m = line.match(/^\S+ (\S+) \[([^\]]+)\] \/(.*)\//);
  if (!m || cedict.has(m[1])) continue;
  const syls = m[2].split(' ').map(markTone);
  if (syls.every(Boolean) && syls.length === [...m[1]].length) {
    cedict.set(m[1], { syls, ok: !/[A-Z]/.test(m[2]) && !VULGAR.test(m[3]) });
  }
}
console.log(`CC-CEDICT: ${cedict.size} 词`);

/* ── jieba 词频表：cnchar 词表覆盖太窄（8105 字里近 5000 字没词），按频次补常用词 ── */
const JIEBA_URL = 'https://raw.githubusercontent.com/fxsjy/jieba/master/jieba/dict.txt';
const jiebaPath = join(root, 'data-src/jieba-dict.txt');
if (!existsSync(jiebaPath)) {
  writeFileSync(jiebaPath, await download(JIEBA_URL));
}

// 字 -> 候选词（按频次降序）。只要 2~4 字、全在 8105 表内的词；词性标注不可靠，不拿它过滤
const gscSet = new Set(allChars);
const jiebaWords = [];
for (const line of readFileSync(jiebaPath, 'utf8').split('\n')) {
  const [word, freq] = line.split(' ');
  if (!word || word.length < 2 || word.length > 4) continue;
  if (![...word].every((c) => gscSet.has(c))) continue;
  jiebaWords.push([word, +freq]);
}
jiebaWords.sort((a, b) => b[1] - a[1]);
const candidatesOf = new Map(); // 字 -> [词...]（频次降序）
for (const [word] of jiebaWords) {
  for (const ch of new Set(word)) {
    if (!candidatesOf.has(ch)) candidatesOf.set(ch, []);
    const list = candidatesOf.get(ch);
    if (list.length < 60) list.push(word);
  }
}
console.log(`jieba: ${jiebaWords.length} 个候选词，覆盖 ${candidatesOf.size} 字`);

// 词典里实在找不到合适词的字，手工兜底：
// 拟声/动作字给常用搭配；姓氏、省份简称的词在 CEDICT 里都是专有名词（被上面的过滤挡掉），单独给；
// 纯语气词（咦、矣、耶）和生僻文言字（暝、雯、虬）留空，页面会显示「暂无组词」
const EXTRA_WORDS = {
  叼: ['叼着', '叼走'],
  喵: ['喵喵叫'],
  哞: ['哞哞叫'],
  扛: ['扛着', '扛起'],
  抡: ['抡起'],
  揿: ['揿钮'],
  艘: ['一艘'],
  钗: ['金钗'],
  隼: ['猎隼'],
  浦: ['黄浦江'],
  弗: ['自愧弗如'],
  吴: ['吴国', '姓吴'],
  刘: ['姓刘'],
  赵: ['赵国', '姓赵'],
  蔡: ['姓蔡'],
  魏: ['魏国', '姓魏'],
  彭: ['姓彭'],
  龚: ['姓龚'],
  禹: ['大禹'],
  粤: ['粤菜', '粤语'],
  沪: ['沪剧'],
  滇: ['滇池'],
  赣: ['赣江'],
  皖: ['皖南'],
};

/* ── 字表扫描 ── */
const radicalIndex = {};
const pinyinIndex = {};
const readings = {};
const wordsByReading = {};
const strokeOf = {};
const levelOf = {};
const stripTone = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
let fixed = 0, fellBack = 0, supplemented = 0;

allChars.forEach((ch, i) => {
  levelOf[ch] = i < 3500 ? 1 : i < 6500 ? 2 : 3;
  strokeOf[ch] = cnchar.stroke(ch);
  const raw = String(cnchar.spell(ch, 'poly', 'tone', 'low'));
  const rs = raw.replace(/[()]/g, '').split('|').filter(Boolean);
  readings[ch] = rs;
  for (const py of rs) (pinyinIndex[py] ??= []).push(ch);

  const groups = {};
  const groupOf = (word) => {
    const idx = [...word].indexOf(ch);
    if (idx < 0) return {};
    const fromCedict = cedict.get(word)?.syls[idx];
    let syl = fromCedict;
    if (!syl) {
      fellBack++;
      syl = cnchar.spell(word, 'tone', 'low', 'array')[idx];
    }
    // 先按带调精确匹配，再按不带调匹配（轻声、变调），都不中则归默认读音
    const py = rs.find((r) => r === syl)
      || rs.find((r) => stripTone(r) === stripTone(syl || ''))
      || rs[0];
    return { py, fromCedict, idx };
  };
  const w = cnchar.words(ch) || [];
  for (const word of (Array.isArray(w[0]) ? w.flat() : w)) {
    const { py, fromCedict, idx } = groupOf(word);
    if (!py) continue;
    // 「修正数」统计：只有 CEDICT 命中时才可能与 cnchar 注音不同，此时才值得再算一次对照
    if (fromCedict) {
      const cncharPy = cnchar.spell(word, 'tone', 'low', 'array')[idx];
      if (py !== (rs.find((r) => r === cncharPy) || rs[0])) fixed++;
    }
    (groups[py] ??= []).push(word);
  }
  // cnchar 词表覆盖太窄：某读音词太少时按频次补 jieba 常用词。
  // 补充词必须是 CEDICT 里的正经词条（排除品牌/人名/粗俗词），手工兜底的除外
  const MIN_WORDS = 6;
  for (const word of [...(EXTRA_WORDS[ch] || []), ...(candidatesOf.get(ch) || [])]) {
    if (Object.values(groups).some((g) => g.includes(word))) continue;
    if (!EXTRA_WORDS[ch]?.includes(word) && !cedict.get(word)?.ok) continue;
    const { py } = groupOf(word);
    if (!py) continue;
    if ((groups[py] ??= []).length < MIN_WORDS) { groups[py].push(word); supplemented++; }
  }
  if (!Object.keys(groups).length) return;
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
  `(CEDICT 修正 ${fixed} 个词的归组，jieba 补充 ${supplemented} 个词，${fellBack} 个词回退 cnchar 注音)`
);
