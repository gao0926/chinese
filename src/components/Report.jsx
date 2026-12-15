import { useState } from 'react';
import { activity, reviewQueue } from '../lib/review';
import { categories } from '../lib/practice';

export default function Report({ book, day }) {
  const [period, setPeriod] = useState(7);
  const { timeline, days, attempts, accuracy, distinct, totals } = activity(book, day, period);
  const peak = Math.max(1, ...timeline.map((d) => d.count));
  const { due } = reviewQueue(book, day);
  const pending = Object.values(book.entries).filter((e) => e.needsWork || e.status === 'skipped');
  const handled = attempts + totals.skipped + totals.unavailable;
  return (
    <article className="card report">
      <div className="book-heading">
        <h3>家长报告</h3>
        <div className="seg">
          {[7, 30].map((n) => (
            <button key={n} className={'tab seg-item' + (period === n ? ' active' : '')}
              aria-pressed={period === n} onClick={() => setPeriod(n)}>近 {n} 天</button>
          ))}
        </div>
      </div>
      <div className="score-list">
        <span>练习天数<b>{days} 天</b></span>
        <span>听写字数<b>{distinct} 字</b></span>
        <span>一次写对率<b>{accuracy === null ? '—' : accuracy + '%'}</b></span>
      </div>
      <div className="chart" aria-label="每天听写字数" role="list">
        {timeline.map(({ date, count, trace }) => (
          <div key={date} role="listitem" aria-label={date + ' 听写 ' + count + ' 字，跟写 ' + trace + ' 次'}
            title={date + ' · ' + count + ' 字'}>
            {period === 7 && <small>{count}</small>}
            <span style={{ height: (count ? 6 + count / peak * 55 : 2) + 'px' }} />
          </div>
        ))}
      </div>
      <div className="chart-caption"><small>{timeline[0].date}</small><small>每日听写字数</small><small>{day}</small></div>
      <p>共记录 {handled} 题，完成听写 {attempts} 题，其中一次写对 {totals.right} 题。跳过 {totals.skipped} 题，未加载 {totals.unavailable} 题，均不计入正确率。另跟写 {totals.trace} 次。</p>
      <details>
        <summary>查看统计明细</summary>
        <p>一次写对率按完成听写的题次计算。跟写、跳过、未加载均不计入分母。字数按字和练习音去重，练习天数包含跟写。</p>
        <div className="chips">{Object.entries(categories).map(([key, label]) => (
          <span key={key}>{label} {totals[key]}</span>
        ))}</div>
        {timeline.filter((t) => t.count || t.trace).reverse().map((t) =>
          <div className="day-row" key={t.date}>{t.date}　听写 {t.count} 字，跟写 {t.trace} 次</div>)}
      </details>
      <div className="report-tip">
        <strong>陪练建议</strong>
        <p>{due.length ? '有 ' + due.length + ' 个字到了复习日，先让孩子独立听写，再一起看笔顺。'
          : pending.length ? '还有 ' + pending.length + ' 个字待练。先看看哪些是跳过的，再从错字本里挑几个练一练。'
          : totals.unavailable ? '部分题目没有加载。请检查网络，在听写小结中重试。'
          : !attempts ? '先从一小组听写开始，写完后再看哪些笔画需要帮助。'
          : '暂时没有待练字，可以按孩子的节奏继续下一课。'}</p>
      </div>
    </article>
  );
}
