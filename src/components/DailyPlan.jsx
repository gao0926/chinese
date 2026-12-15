import { dailyPlan } from '../lib/review';
import { questionOf } from '../lib/practice';
import Preferences from './Preferences';

export default function DailyPlan({ book, scope, day, onStart, onBrowse, onPrint, update }) {
  const plan = dailyPlan(book, scope, day);
  const { goal, written, items, reviews, due, next, reason } = plan;
  const draft = book.drafts.find((d) => d.planDay === day);
  const task = draft || { title: '今日练习', planDay: day, source: scope.title, items };
  const remaining = task.items.length - (draft?.results.length || 0);
  const review = { title: '到期复习', items: due.map(questionOf) };
  const parts = [];
  if (reviews) parts.push('复习 ' + reviews + ' 个字');
  if (items.length > reviews) parts.push('练 ' + (items.length - reviews) + ' 个新字');
  return (
    <article className="card daily">
      <div className="book-heading">
        <h3>今日练习</h3>
        <span>已写 <b>{written}</b> / {goal} 字</span>
      </div>
      <progress value={Math.min(goal, written)} max={goal} aria-label="今日目标完成进度" />
      <Preferences {...{ book, update, draft }} />
      <div aria-live="polite">
        {draft ? <p>上次练到了第 {draft.results.length} 题，还剩 {remaining} 题。{draft.source && '原选课为' + draft.source + '。'}</p>
          : <><strong>{items.length ? parts.join('，再') + '。' : written >= goal
            ? '今天的目标完成啦！' : '当前选课没有更多新字了，休息一下或换一课。'}</strong>
            {!!items.length && <p>{reason}</p>}</>}
      </div>
      <div className="book-actions">
        {!!remaining && <button className="btn red" onClick={() => onStart(task)}>
          {draft ? '接着今天的练习' : '开始今日练习'} · {remaining} 字
        </button>}
        <button className="tab" onClick={onBrowse}>{scope.title} · {draft ? '下组换课' : '换课'}</button>
      </div>
      <details>
        <summary>复习安排 · 到期 {due.length} 字</summary>
        <p>听写独立写对后，间隔 1、3、7、14、30 天复习。同一天重复写对只升一级。需要提示、写错或跳过，次日再练。未加载不改变进度。</p>
        <p>复习字来自以往练习，优先选最早到期的字。新字或到期字不足时，另一类会补上空位。</p>
        {next && <p>下一次安排在 {next.due}。</p>}
        {!!due.length && <div className="book-actions">
          <button className="chip" onClick={() => onStart(review)}>复习全部 {due.length} 字</button>
          <button className="chip" onClick={() => onPrint(review)}>打印复习字帖</button>
        </div>}
      </details>
    </article>
  );
}
