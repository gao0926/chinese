import { fetchWithin } from './fetch';

/* 笔画数据自托管加载（public/hanzi-data/<字>.json），带内存缓存 */
const cache = new Map();

export function loadCharData(ch) {
  if (cache.has(ch)) return cache.get(ch);
  const p = fetchWithin(`/hanzi-data/${encodeURIComponent(ch)}.json`, (res) => {
    if (!res.ok) throw new Error(`no data for ${ch}`);
    return res.json().then((data) => {
      if (!data?.strokes?.length || data.medians?.length !== data.strokes.length) throw new Error('incomplete strokes');
      return data;
    });
  }, 8000)
    .catch((err) => {
      cache.delete(ch); // 失败不缓存，下次可重试
      throw err;
    });
  cache.set(ch, p);
  return p;
}
