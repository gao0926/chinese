import { categories, questionOf } from './practice.js';
import { itemKey } from './learning.js';

// 使用日历日，跨月和夏令时都按本地日期比较。
export function shiftDay(day, delta) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

const intervals = [1, 3, 7, 14, 30];
export function reviewDate(entry) {
  const rank = entry.status === 'right' ? Math.max(0, entry.streak - 1) : 0;
  return shiftDay(entry.day, intervals[Math.min(rank, intervals.length - 1)]);
}

export function reviewQueue(book, day) {
  const queue = Object.values(book.entries).map((entry) => ({ ...entry, due: reviewDate(entry) }));
  queue.sort((a, b) => a.due.localeCompare(b.due) || Number(b.needsWork) - Number(a.needsWork)
    || b.errors - a.errors || a.day.localeCompare(b.day));
  return { due: queue.filter((e) => e.due <= day), next: queue.find((e) => e.due > day) };
}

export const GOALS = [4, 8, 12, 16];
export const FOCUS = { auto: '自动搭配', review: '复习优先', fresh: '新字优先' };
export const FEELINGS = { hard: '有点难', fine: '刚刚好', easy: '很轻松' };

export function preferences(book) {
  const { goal, focus } = book.preferences || {};
  return {
    goal: GOALS.includes(goal) ? goal : 8,
    focus: Object.hasOwn(FOCUS, focus) ? focus : 'auto',
  };
}

// 只调整下一组的题量和复习比例，不改变判分、选课范围或已开始的题目。
function recommend(book, day, focus) {
  if (focus === 'review') return { ratio: 1, reason: '按你的选择，先排到期字，名额还有空余再加新字。' };
  if (focus === 'fresh') return { ratio: 0.25, reason: '优先为新字留出位置，再用到期字补齐。' };
  const feedback = book.feedback;
  if (feedback?.day >= shiftDay(day, -6) && feedback.day <= day &&
      Object.hasOwn(FEELINGS, feedback.value)) {
    const comment = '上次你选了“' + FEELINGS[feedback.value] + '”。';
    if (feedback.value === 'hard') return { short: true, ratio: 0.8, reason: comment + '拆成小组，优先巩固旧字。' };
    if (feedback.value === 'easy') return { ratio: 0.25, reason: comment + '这次多留一些位置给新字。' };
    return { ratio: 0.5, reason: comment + '这次尽量平衡新字和复习。' };
  }
  const { attempts, totals } = activity(book, day, 7);
  const count = attempts + totals.skipped;
  if (count < 4) return { ratio: 1, reason: '最近练习还少，优先安排到期字，再练本课的新字。' };
  if (totals.right / count < 0.6) return {
    short: true, ratio: 0.8, reason: '近 7 天有较多修正、提示或跳过。先练一小组，多复习。'
  };
  if (totals.right / count >= 0.9) return { ratio: 0.25, reason: '近 7 天大部分字一次写对，今天多练新字。' };
  return { ratio: 0.5, reason: '参考近 7 天的听写情况，尽量平衡新字和复习。' };
}

export function dailyPlan(book, scope, day) {
  const { due, next } = reviewQueue(book, day);
  const fresh = scope.items.filter((i) => !book.entries[itemKey(i)]);
  const { goal, focus } = preferences(book);
  const { ratio, short, reason } = recommend(book, day, focus);
  const written = book.days[day]?.written.length || 0;
  const room = Math.max(0, Math.min(goal - written, short ? goal / 2 : goal));
  const reviews = Math.min(due.length, Math.max(Math.ceil(room * ratio), room - fresh.length));
  const items = [...due.slice(0, reviews), ...fresh.slice(0, room - reviews)].map(questionOf);
  let explanation = reason;
  if (!due.length) explanation = short
    ? '今天没有到期字，先用一小组新字找找感觉。'
    : '今天没有到期字，新字来自当前选择的课本范围。';
  else if (!fresh.length) explanation = '当前选课没有更多新字，这一组只复习到期字。';
  else if (reviews === items.length && ratio < 1 && items.length) {
    explanation = short ? '这一组少写几个，先复习到期字。' : '剩余名额先留给到期字。';
  }
  return { goal, focus, written, items, reviews, due, next, reason: explanation };
}

export function activity(book, day, period) {
  const dates = Array.from({ length: period }, (_, i) => shiftDay(day, 1 - period + i));
  const keys = [...Object.keys(categories), 'trace'];
  const totals = Object.fromEntries(keys.map((key) => [key, 0]));
  const unique = new Set();
  const timeline = dates.map((date) => {
    const row = book.days[date];
    if (!row) return { date, count: 0, trace: 0 };
    row.written.forEach((key) => unique.add(key));
    for (const k of keys) totals[k] += row[k];
    return { date, count: row.written.length, trace: row.trace };
  });
  const days = timeline.filter((d) => d.count || d.trace).length;
  const attempts = totals.right + totals.corrected + totals.hinted + totals.wrong;
  const accuracy = attempts ? Math.round(totals.right * 100 / attempts) : null;
  return { totals, timeline, days, attempts, accuracy, distinct: unique.size };
}
