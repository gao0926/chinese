import { dailyPlan } from '../lib/review';
import { questionOf } from '../lib/practice';

export default function DailyPlan({ book, scope, day, onStart, onBrowse, onPrint }) {
  const { goal, written, items, reviews, due, next } = dailyPlan(book, scope, day);
  const draft = book.drafts.find((d) => d.planDay === day);
  const task = draft || { title: '今日练习', planDay: day, items };
  const remaining = task.items.length - (draft?.results.length || 0);
  const review = { title: '到期复习', items: due.map(questionOf) };
  return (
    <article className="card daily">
      <div className="book-heading">
        <h3>今日练习</h3>
        <span>已写 <b>{written}</b> / {goal} 字</span>
      </div>
      <progress value={Math.min(goal, written)} max={goal} aria-label="今日目标完成进度" />
      {draft ? <p>上次练到了第 {draft.results.length} 题，还剩 {remaining} 题。</p>
        : items.length ? <p>{[reviews ? '复习 ' + reviews + ' 个字' : '', items.length > reviews ? '练 ' + (items.length - reviews) + ' 个新字' : ''].filter(Boolean).join('，再')}。</p>
        : <p>{written >= goal ? '今天的目标完成啦！' : '当前选课没有更多新字了，休息一下或换一课。'}</p>}
      <div className="book-actions">
        {!!remaining && <button className="btn red" onClick={() => onStart(task)}>
          {draft ? '接着今天的练习' : '开始今日练习'} · {remaining} 字
        </button>}
        <button className="tab" onClick={onBrowse}>{scope.title} · 换课</button>
      </div>
      <details>
        <summary>复习安排 · 到期 {due.length} 字</summary>
        <p>听写独立写对后，间隔 1、3、7、14、30 天复习。同一天重复写对只升一级。需要提示、写错或跳过，次日再练。未加载不改变进度。</p>
        {next && <p>下一次安排在 {next.due}，到期的字优先出现在今日练习里。</p>}
        {!!due.length && <div className="book-actions">
          <button className="chip" onClick={() => onStart(review)}>复习全部 {due.length} 字</button>
          <button className="chip" onClick={() => onPrint(review)}>打印复习字帖</button>
        </div>}
      </details>
    </article>
  );
}
