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

export function dailyPlan(book, scope, day) {
  const { due, next } = reviewQueue(book, day);
  const fresh = scope.items.filter((i) => !book.entries[itemKey(i)]);
  const goal = 8;
  const written = book.days[day]?.written.length || 0;
  const room = Math.max(0, goal - written);
  const items = [...due, ...fresh].slice(0, room).map(questionOf);
  const reviews = Math.min(due.length, items.length);
  return { goal, written, items, reviews, due, next };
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
