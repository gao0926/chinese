// 保留每道题的册次。跨册练习同一个字也可以使用不同的读音。
export function lessonTask(volume, lesson) {
  const lessons = lesson ? [lesson] : volume.lessons;
  const items = lessons.flatMap((l) => l.write.map((ch) => ({
    ch, volume: volume.key, lesson: l.label,
  })));
  return { segmented: !lesson, title: volume.name + ' · ' + (lesson?.label ?? '全册'), items };
}

export const categories = {
  right: '一次写对', corrected: '修正完成', hinted: '提示完成',
  wrong: '需要再练', skipped: '跳过', unavailable: '未加载',
};

export function outcome({ unavailable, skipped, hinted, mistakes }) {
  if (unavailable) return 'unavailable';
  if (skipped) return 'skipped';
  if (hinted) return 'hinted';
  return mistakes === 0 ? 'right' : mistakes === 1 ? 'corrected' : 'wrong';
}

export function summarize(results) {
  const counts = Object.fromEntries(Object.keys(categories).map((key) => [key, 0]));
  for (const r of results) counts[outcome(r)]++;
  return counts;
}

export const toReview = (r) => !['right', 'unavailable'].includes(outcome(r));
export const questionOf = ({ ch, volume, lesson }) => ({ ch, volume, lesson });
