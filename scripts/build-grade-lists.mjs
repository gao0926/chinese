/**
 * 生成年级字表 src/data/gradeLists.json（一次性运行，不在构建链上）。
 *
 * 数据源（见 data-src/README.md）：
 *   - data-src/textbooks/<册名>.pdf   统编教材官方 PDF（有文字层），用 pdftotext -bbox-layout 取字坐标
 *   - data-src/transcripts/<册名>.txt 无法下载 PDF 的册次，由书末页面图片人工转写
 *   - data-src/textbooks/books.json  册次 → 版本（2024 新版 / 旧版）
 *
 * 校验：每表解析出的新字数必须等于书末「共 N 个字」；识字表中蓝色多音字（此前已学）
 * 通过跨册去重剔除。校验不过直接报错退出，不写文件。
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'data-src');
const books = JSON.parse(readFileSync(join(srcDir, 'textbooks/books.json'), 'utf8'));
const gsc8105 = new Set(JSON.parse(readFileSync(join(root, 'src/data/gsc8105.json'), 'utf8')));

const GRADES = ['一', '二', '三', '四', '五', '六'];
const VOLUMES = GRADES.flatMap((g, i) => [
  { key: `${i + 1}a`, grade: i + 1, term: '上', name: `${g}年级上册` },
  { key: `${i + 1}b`, grade: i + 1, term: '下', name: `${g}年级下册` },
]);

const isHan = (s) => /^[一-鿿]$/.test(s);
const LABEL = /^(语文园地[一二三四五六七八]?|识字|阅读|汉语拼音|口语交际|习作|快乐读书吧|综合性学习)$/;

/* 把一个 token 拆成表格里的汉字（带插值坐标）；标签、脚注、页脚等返回空 */
function splitTableWord(w) {
  const raw = w.t.replace(/[\s\d]/g, '');
  if (!raw || raw.length > 20 || !/^[一-鿿]+$/.test(raw) || LABEL.test(raw)) return [];
  const step = (w.x2 - w.x) / w.t.length;
  const out = [];
  for (let i = 0; i < w.t.length; i++) {
    if (isHan(w.t[i])) out.push({ ...w, t: w.t[i], x: w.x + step * i, x2: w.x + step * (i + 1) });
  }
  return out;
}

/* ── PDF：按坐标解析 ── */
function pdfWords(pdfPath) {
  const xml = execFileSync('pdftotext', ['-bbox-layout', pdfPath, '-'], {
    encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'],
  });
  const pages = [];
  const pageRe = /<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g;
  const lineRe = /<line[^>]*>([\s\S]*?)<\/line>/g;
  const wordRe = /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g;
  let pm;
  while ((pm = pageRe.exec(xml))) {
    const lines = [];
    let lm;
    while ((lm = lineRe.exec(pm[3]))) {
      const words = [];
      let wm;
      while ((wm = wordRe.exec(lm[1]))) {
        words.push({ x: +wm[1], y: +wm[2], x2: +wm[3], y2: +wm[4], t: wm[5] });
      }
      if (words.length) lines.push({ y: words[0].y, text: words.map((w) => w.t).join(''), words });
    }
    pages.push({ w: +pm[1], h: +pm[2], lines });
  }
  return pages;
}

/* 在全书后半部分找最后一次出现的标题行（避开目录页） */
function findHeading(pages, title) {
  let hit = null;
  for (let p = Math.floor(pages.length / 2); p < pages.length; p++) {
    for (const ln of pages[p].lines) {
      if (ln.text.replace(/[①\s]/g, '') === title) hit = { p, y: ln.y };
    }
  }
  if (!hit) throw new Error(`找不到标题「${title}」`);
  return hit;
}

/* 取 [from, to) 之间的表，返回 { lessons: [{ label, chars }] 按课本顺序, total } */
function extractTable(pages, from, to) {
  let total = null;
  const items = [];
  for (let p = from.p; p <= to.p && total == null; p++) {
    const page = pages[p];
    let lines = page.lines.filter((ln) =>
      (p > from.p || ln.y > from.y) && (p < to.p || ln.y < to.y));
    // 表以「（共 N 个字）」结束，之后（笔画名称表等）不再属于本表
    const countLine = lines.find((l) => /共\s*\d+\s*个/.test(l.text));
    if (countLine) {
      total = +countLine.text.match(/共\s*(\d+)\s*个/)[1];
      lines = lines.filter((l) => l.y < countLine.y);
    }
    if (process.env.DEBUG === 'lines') {
      console.log(`--- page ${p} (${lines.length} lines)`);
      for (const l of lines) console.log(`  y=${l.y.toFixed(0)} ${l.words.map((w) => `${w.t}@${w.x.toFixed(0)}`).join('|')}`);
    }
    // 表格里的字有时整行被合成一个 token（可能夹带课号/制表符），拆成单字并按宽度插值 x
    const hanWords = lines.flatMap((ln) => ln.words
      // 旧版 PDF 有倾斜的「统编版」水印：字号巨大或落在页面之外，还有零散单字
      .filter((w) => w.x >= 0 && w.x2 <= page.w && w.y2 - w.y < 30
        && !(ln.words.length === 1 && /^[统编版]$/.test(w.t)))
      .flatMap(splitTableWord));
    if (process.env.DEBUG) {
      for (const ln of lines) {
        const odd = ln.words.filter((w) => /[一-鿿]/.test(w.t) && !splitTableWord(w).length);
        if (odd.length) console.log(`  REJECT p${p} y=${ln.y.toFixed(0)}: ${odd.map((w) => JSON.stringify(w.t)).join(' ')}`);
      }
    }
    hanWords.sort((a, b) => a.y - b.y || a.x - b.x);
    const yRows = [];
    for (const w of hanWords) {
      const last = yRows[yRows.length - 1];
      if (last && Math.abs(last.y - w.y) < 4) last.words.push(w);
      else yRows.push({ y: w.y, words: [w] });
    }
    // 分栏：靠课号 / 「语文园地」标签的 x 判定。低年级写字表整页双栏，识字表局部双栏，
    // 左栏长行可能横跨到右栏位置，所以按「同一行是否有右栏标签」判断，无标签的续行看首字位置
    const sameRow = (a, b) => Math.abs(a.y - b.y) < 8;
    const labels = lines.flatMap((ln) => ln.words
      .filter((w) => /^\s*(\d+|语文园地)/.test(w.t))
      .filter((w) => yRows.some((r) => sameRow(r, w))));
    // 「识字 / 阅读 / 汉语拼音」小节标签自成一行，课号在小节内编号
    const sections = lines.flatMap((ln) => ln.words.filter((w) => /^(识字|阅读|汉语拼音)$/.test(w.t.trim())));
    const leftX = Math.min(...labels.map((w) => w.x));
    const rightLabels = labels.filter((w) => w.x > leftX + page.w * 0.3);
    const boundary = rightLabels.length ? (leftX + Math.min(...rightLabels.map((w) => w.x))) / 2 : Infinity;
    const labelText = (w) => w && (w.t.match(/^\s*(\d+)/)?.[1] ?? w.t.match(/^\s*(语文园地[一二三四五六七八]?)/)[1]);
    const cols = [[], []]; // 左栏、右栏各自按 y 排的条目：{ y, kind: 'section'|'row', text | label, chars }
    for (const s of sections) cols[s.x < boundary ? 0 : 1].push({ y: s.y, kind: 'section', text: s.t.trim() });
    for (const r of yRows) {
      r.words.sort((a, b) => a.x - b.x);
      const rl = rightLabels.find((w) => sameRow(w, r));
      const ll = labels.find((w) => w.x < boundary && sameRow(w, r));
      const cut = rl ? rl.x : (ll || r.words[0].x < boundary) ? Infinity : -Infinity;
      const l = r.words.filter((w) => w.x < cut).map((w) => w.t);
      const rr = r.words.filter((w) => w.x >= cut).map((w) => w.t);
      if (l.length) cols[0].push({ y: r.y, kind: 'row', label: labelText(ll), chars: l });
      if (rr.length) cols[1].push({ y: r.y, kind: 'row', label: labelText(rl), chars: rr });
    }
    for (const col of cols) items.push(...col.sort((a, b) => a.y - b.y));
  }
  // 顺着阅读顺序把行归到课：有课号开新课，没课号的是上一课的续行
  const lessons = [];
  let section = '', lastNum = '';
  for (const it of items) {
    if (it.kind === 'section') { section = it.text; continue; }
    if (it.label) {
      let label = it.label;
      if (/^\d+$/.test(label)) { lastNum = label; label = section + label; }
      else if (label === '语文园地') label = `语文园地·${lastNum}课后`; // 高年级园地不带序号，用位置区分
      lessons.push({ label, chars: [...it.chars] });
    } else if (lessons.length) lessons[lessons.length - 1].chars.push(...it.chars);
    else throw new Error('表格首行没有课号');
  }
  return { lessons, total };
}

function fromPdf(vol) {
  const pages = pdfWords(join(srcDir, 'textbooks', `${vol.name}.pdf`));
  const write = findHeading(pages, '写字表');
  const end = { p: pages.length - 1, y: Infinity };
  // 只有六年级没有识字表；其他年级找不到标题就是解析失败，必须报错
  const read = vol.grade === 6 ? null : extractTable(pages, findHeading(pages, '识字表'), write);
  // 写字表之后还有笔画/偏旁/词语表，extractTable 截到「共 N 个字」所在行为止
  return { read, write: extractTable(pages, write, end) };
}

/* ── 人工转写 ── */
function fromTranscript(name) {
  const text = readFileSync(join(srcDir, 'transcripts', `${name}.txt`), 'utf8');
  const tables = {};
  let cur = null;
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    const where = `${name}.txt 第 ${i + 1} 行`;
    const h = line.match(/^##\s*(识字表|写字表)/);
    if (h) { cur = tables[h[1]] = { lessons: [], total: null, blue: new Set() }; return; }
    if (!line || line.startsWith('#')) return;
    if (!cur) throw new Error(`${where}：内容出现在「## 识字表/写字表」标题之前`);
    const c = line.match(/^共\s*(\d+)/);
    if (c) { cur.total = +c[1]; return; }
    const [label, ...rest] = line.split(/\s+/);
    const chars = rest.join('');
    if (!/^(\*?[一-鿿])+$/.test(chars)) throw new Error(`${where}：字段只能是汉字和 * 标记，得到「${chars}」`);
    const row = [];
    for (let j = 0; j < chars.length; j++) {
      if (chars[j] === '*') { cur.blue.add(chars[j + 1]); row.push(chars[++j]); }
      else row.push(chars[j]);
    }
    cur.lessons.push({ label, chars: row });
  });
  if (!tables['写字表']) throw new Error(`${name}.txt 缺少「## 写字表」`);
  return { read: tables['识字表'] || null, write: tables['写字表'] };
}

/* ── 汇总 + 校验 ── */
// 新版册次只对新版谱系去重（教材按自身谱系标注蓝字）；旧版下册接在新版之后，对全部已学去重
const seenNew = new Set();
const seenOld = new Set();
const out = [];
const warnings = [];
let failed = false;
const fail = (msg) => { failed = true; console.error('✗ ' + msg); };

/* 识字表新字数与书上标注的已知偏差（精确钉死，其他任何偏差都报错）：
 *   二下 449/450：第 16 课「永」二上已学，教材仍计为新字
 *   三下 251/250：第 7 课「撒」标蓝（此前已学）但任何识字表都没有它
 *   四下/五下：旧版接在新版上册之后，新版提前教了不少字，去重后少于书上标注 */
const KNOWN_READ_COUNTS = { 二年级下册: 449, 三年级下册: 251, 四年级下册: 211, 五年级下册: 164 };
const EDITIONS = { 2024: '2024新版', old: '旧版' };

/* 平台下载失败时会留下 401 的 HTML 小文件，不能当 PDF 用 */
const isRealPdf = (p) => existsSync(p) && readFileSync(p).subarray(0, 5).toString() === '%PDF-';

try { execFileSync('pdftotext', ['-v'], { stdio: 'ignore' }); } catch {
  console.error('需要 poppler 的 pdftotext（brew install poppler）'); process.exit(1);
}

for (const vol of VOLUMES) {
  const meta = books[vol.name];
  if (!meta) { fail(`${vol.name}: books.json 缺少条目`); continue; }
  const edition = EDITIONS[meta.edition];
  if (!edition) { fail(`${vol.name}: books.json 的 edition「${meta.edition}」未知，只认 ${Object.keys(EDITIONS).join('/')}`); continue; }
  const hasTranscript = existsSync(join(srcDir, 'transcripts', `${vol.name}.txt`));
  const hasPdf = !hasTranscript && isRealPdf(join(srcDir, 'textbooks', `${vol.name}.pdf`));
  if (!hasTranscript && !hasPdf) {
    fail(`${vol.name}: 既无 data-src/transcripts/${vol.name}.txt 也无可用 PDF，取数方法见 data-src/README.md`);
    continue;
  }
  const src = hasPdf ? fromPdf(vol) : fromTranscript(vol.name);

  const isNew = edition === '2024新版';
  const seenRead = isNew ? seenNew : new Set([...seenNew, ...seenOld]);
  // 课的顺序以识字表为准，写字表里独有的课插在它前一课之后。
  // 不带序号的「语文园地·N课后」两表可能挂在不同的 N 后（某表缺了中间几课），
  // 匹配不到时在「本表下一课之前」找一个还没有这类字的园地合并，避免同一处园地拆成两个课
  const lessons = [];
  const lessonOf = (label, afterIdx, kind, nextKnownIdx) => {
    let i = lessons.findIndex((l) => l.label === label);
    if (i < 0 && /^语文园地/.test(label) && kind) {
      const end = nextKnownIdx < 0 ? lessons.length : nextKnownIdx;
      const cand = lessons.slice(afterIdx + 1, end)
        .findIndex((l) => /^语文园地/.test(l.label) && !l[kind].length);
      if (cand >= 0) i = afterIdx + 1 + cand;
    }
    if (i < 0) { i = afterIdx + 1; lessons.splice(i, 0, { label, read: [], write: [] }); }
    return i;
  };
  // 本表后续第一个已在合并列表中的课的位置（园地合并的搜索边界）
  const nextKnown = (tableLessons, i) => {
    for (const les of tableLessons.slice(i + 1)) {
      const at = lessons.findIndex((l) => l.label === les.label);
      if (at >= 0) return at;
    }
    return -1;
  };
  let read = [];
  if (src.read) {
    const dropped = [];
    let at = -1;
    src.read.lessons.forEach((les, i) => {
      at = lessonOf(les.label, at, 'read', nextKnown(src.read.lessons, i));
      for (const ch of les.chars) {
        if (seenRead.has(ch) || read.includes(ch)) dropped.push(ch);
        else { read.push(ch); lessons[at].read.push(ch); }
      }
    });
    if (src.read.blue) {
      const wrongBlue = [...src.read.blue].filter((ch) => !dropped.includes(ch));
      const wrongNew = dropped.filter((ch) => !src.read.blue.has(ch));
      if (wrongBlue.length) warnings.push(`${vol.name} 识字表：标为多音字但此前未学 ${wrongBlue.join('')}`);
      if (wrongNew.length) warnings.push(`${vol.name} 识字表：未标多音字但此前已学 ${wrongNew.join('')}`);
    }
    const note = `${vol.name} 识字表：新字 ${read.length}，书上标注 ${src.read.total}，剔除已学 ${dropped.length}${dropped.length ? '（' + dropped.join('') + '）' : ''}`;
    const expected = KNOWN_READ_COUNTS[vol.name] ?? src.read.total;
    if (src.read.total == null) fail(`${vol.name} 识字表：找不到「共 N 个」`);
    else if (read.length !== expected) fail(note + `，应为 ${expected}`);
    else if (expected !== src.read.total) warnings.push(note + '（已知偏差）');
    else console.log('✓ ' + note);
    read.forEach((ch) => (isNew ? seenNew : seenOld).add(ch));
  }

  const write = [];
  let at = -1;
  src.write.lessons.forEach((les, i) => {
    at = lessonOf(les.label, at, 'write', nextKnown(src.write.lessons, i));
    for (const ch of les.chars) {
      if (!write.includes(ch)) { write.push(ch); lessons[at].write.push(ch); }
    }
  });
  const wnote = `${vol.name} 写字表：${write.length} 字，书上标注 ${src.write.total}`;
  if (write.length !== src.write.total) fail(wnote); else console.log('✓ ' + wnote);
  const notRead = write.filter((ch) => !seenNew.has(ch) && !seenOld.has(ch));
  if (notRead.length) warnings.push(`${vol.name} 写字表有 ${notRead.length} 字未出现在此前识字表：${notRead.join('')}`);
  const unknown = [...read, ...write].filter((ch) => !gsc8105.has(ch));
  if (unknown.length) warnings.push(`${vol.name} 有字不在通用规范汉字表：${unknown.join('')}`);
  const noStroke = [...read, ...write].filter((ch) => !existsSync(join(root, 'public/hanzi-data', `${ch}.json`)));
  if (noStroke.length) warnings.push(`${vol.name} 有字缺笔画数据：${noStroke.join('')}`);

  const empty = lessons.filter((l) => !l.read.length && !l.write.length).map((l) => l.label);
  if (empty.length) warnings.push(`${vol.name} 有课去重后没有新字：${empty.join('、')}`);
  out.push({ ...vol, edition, source: hasPdf ? 'pdf' : 'transcript', lessons, read, write });
}

for (const w of warnings) console.warn('! ' + w);
if (failed) { console.error('校验失败，未写入文件'); process.exit(1); }

writeFileSync(join(root, 'src/data/gradeLists.json'), JSON.stringify(out));
const tr = out.reduce((n, v) => n + v.read.length, 0);
const tw = out.reduce((n, v) => n + v.write.length, 0);
console.log(`gradeLists.json: ${out.length} 册，识字 ${tr}，写字 ${tw}`);
