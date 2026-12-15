import { teachingFor } from '../data/teaching.js';
import { categories, outcome, questionOf, summarize } from './practice.js';

export const STORE = 'coco-learning-v1';
export const emptyBook = () => ({ version: 1, entries: {}, days: {}, drafts: [], last: null });

// 以当地日历日分组，避免 UTC 日期造成早上练习被记录到昨天。
export function dayKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, '0')).join('-');
}

// 同字同音共享学习成果。不同读音分别保存，并保留练习时的上下文。
export function itemKey(item) {
  return item.ch + '/' + (teachingFor(item.ch, item.volume).py || '');
}

export function decodeBook(raw) {
  if (raw == null) return emptyBook();
  const data = JSON.parse(raw);
  const valid = (item) => typeof item?.ch === 'string' && /^\p{Unified_Ideograph}$/u.test(item.ch);
  const validTask = (task) => typeof task?.title === 'string' &&
    Array.isArray(task.items) && task.items.length && task.items.every(valid) &&
    Array.isArray(task.results) && task.results.length <= task.items.length &&
    task.results.every((r, i) => valid(r) && itemKey(r) === itemKey(task.items[i]));
  const validDate = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s));
  const count = (n) => Number.isSafeInteger(n) && n >= 0;
  const validEntry = (e) => valid(e) && validDate(e.day) && Object.hasOwn(categories, e.status)
    && count(e.streak) && count(e.errors) && count(e.attempts);
  const validDay = ([key, d]) => validDate(key) && Array.isArray(d?.written)
    && [...Object.keys(categories), 'trace'].every((k) => count(d[k]));
  if (data?.version !== 1 || !data.entries || !Object.values(data.entries).every(validEntry)
      || !data.days || !Object.entries(data.days).every(validDay)
      || !Array.isArray(data.drafts) || !data.drafts.every(validTask)
      || (data.last && !validTask(data.last))) throw new Error('无法读取学习记录');
  return data;
}

function updateDay(book, day, status, key) {
  const row = book.days[day] || { ...summarize([]), trace: 0, written: [] };
  const written = ['trace', 'skipped', 'unavailable'].includes(status) || row.written.includes(key)
    ? row.written : [...row.written, key];
  const days = { ...book.days, [day]: { ...row, [status]: row[status] + 1, written } };
  for (const old of Object.keys(days).sort().slice(0, -90)) delete days[old];
  return days;
}

export function recordTrace(book, day = dayKey()) {
  return { ...book, days: updateDay(book, day, 'trace') };
}

export function recordAnswer(book, task, results, day = dayKey()) {
  const answer = results[results.length - 1];
  const status = outcome(answer);
  const key = itemKey(answer);
  const prior = book.entries[key];
  const drafts = book.drafts.filter((d) => d.id !== task.id);
  const progress = { ...task, results };
  const done = results.length === task.items.length;
  if (!done) drafts.unshift(progress);

  const entries = { ...book.entries };
  // 缺资源不改变任何字的掌握程度。跳过也不覆盖原有的错字记录。
  if (status !== 'unavailable') {
    const right = status === 'right';
    const skipped = status === 'skipped';
    const entry = {
      ...questionOf(answer), day, status,
      attempts: (prior?.attempts || 0) + Number(!skipped),
      errors: (prior?.errors || 0) + Number(!right && !skipped),
      needsWork: skipped ? !!prior?.needsWork : !right,
      streak: right ? (prior?.streak || 0) + Number(prior?.day !== day || !prior?.streak) : 0,
    };
    delete entries[key];
    entries[key] = entry;
  }
  return {
    ...book, entries, days: updateDay(book, day, status, key),
    drafts: drafts.slice(0, 5), last: done ? progress : book.last,
  };
}
