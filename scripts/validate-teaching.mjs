// 构建时检查教学数据与字表、实际打包的笔画是否仍然匹配。
import { readFileSync } from 'node:fs';
import { byVolume, teachingFor } from '../src/data/teaching.js';
import { RADICALS, teachingStrokes } from '../src/data/radicals.js';

const json = (path) => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));
const volumes = json('src/data/gradeLists.json');
const { readings, pinyinIndex } = json('src/data/generated.json');
for (const [py, chars] of Object.entries(pinyinIndex)) {
  if (!/^\p{Script=Latin}+$/u.test(py) || !chars.every((ch) => readings[ch]?.includes(py))) {
    throw new Error('拼音索引与字典不一致 ' + py);
  }
}
// 源字典缺少下列例词对应的读音。单独列出，避免配置拼写错误悄悄混入。
const supplements = { 混: 'hùn', 咧: 'liě' };
let written = 0;
let poly = 0;
let demos = 0;
for (const volume of volumes) {
  const labels = volume.lessons.map((lesson) => lesson.label);
  const read = volume.lessons.flatMap((lesson) => lesson.read);
  if (new Set(labels).size !== labels.length || read.join('') !== volume.read.join('')) {
    throw new Error(volume.name + ' 课次重复或识字表顺序不符');
  }
  const chars = volume.lessons.flatMap((lesson) => lesson.write);
  if (chars.join('') !== volume.write.join('') || new Set(chars).size !== chars.length) {
    throw new Error(volume.name + ' 写字表与课次不一致或有重复字，请核对按册选音规则');
  }
  const selected = byVolume[volume.key];
  for (const ch of Object.keys(selected)) {
    if (!chars.includes(ch)) throw new Error(volume.name + ' 没有写字任务 ' + ch);
  }
  for (const ch of chars) {
    const label = volume.name + ' ' + ch;
    const { py, word } = teachingFor(ch, volume.key);
    const options = readings[ch];
    if (!options?.length || options.includes(ch)) throw new Error(label + ' 无有效读音');
    if (py && !options.includes(py) && supplements[ch] !== py) {
      throw new Error(label + ' 练习读音需复核 ' + py);
    }
    if (options.length > 1) {
      poly++;
      if (!selected[ch] || !py || !word) throw new Error(label + ' 缺少多音字练习用音或例词');
    }
    if (word && (word.length < 2 || !word.includes(ch))) throw new Error(label + ' 例词不匹配');
    if (!word && !json('public/words/' + ch + '.json')[options[0]]?.some((w) => w.length >= 2 && w.includes(ch))) {
      throw new Error(label + ' 缺少听写例词');
    }
    written++;
  }
}

for (const { name, ex } of RADICALS) {
  for (const ch of ex) {
    const count = json('public/hanzi-data/' + ch + '.json').strokes.length;
    const positions = teachingStrokes(ch, count);
    if (!positions.length || positions.some((n, i) =>
      !Number.isInteger(n) || n < 0 || n >= count || (i > 0 && n <= positions[i - 1]))) {
      throw new Error(name + ' ' + ch + ' 的笔画索引无效');
    }
    demos++;
  }
}
console.log(`教学数据校验通过：${volumes.length} 册，${written} 条写字任务，${poly} 条多音字任务，${demos} 个偏旁示例`);
