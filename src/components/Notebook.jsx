import DailyPlan from './DailyPlan';
import Report from './Report';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import volumes from '../data/gradeLists.json';
import { teachingFor } from '../data/teaching';
import generated from '../data/generated.json';
import { categories, questionOf } from '../lib/practice';
import { dayKey, itemKey } from '../lib/learning';

function ClearBook({ onClose, onClear }) {
  const modal = useRef(null);
  useLayoutEffect(() => {
    const dialog = modal.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="card confirm" ref={modal} aria-labelledby="clear-title"
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h3 id="clear-title">清空本机学习记录？</h3>
      <p>将删除本浏览器的进度、错字本、统计和练习偏好。清空后无法恢复，课本选课不受影响。</p>
      <div className="controls">
        <button className="btn" onClick={onClose}>取消</button>
        <button className="btn red" onClick={onClear}>确认清空</button>
      </div>
    </dialog>
  );
}

export default function Notebook({ book, scope, update, onStart, onPrint, onSelect, onBrowse, onClear, temporary }) {
  const [confirm, setConfirm] = useState(false);
  const [filter, setFilter] = useState('all');
  const all = Object.values(book.entries).reverse();
  const needs = all.filter((e) => e.needsWork || e.status === 'skipped');
  const entries = needs.filter((e) => filter === 'all' || (filter === 'errors' ? e.needsWork : !e.needsWork));
  const practice = { title: filter === 'errors' ? '错字本' : '我的待练字', items: entries.map(questionOf) };
  const [day, setDay] = useState(dayKey);
  useEffect(() => {
    const checkDay = () => setDay(dayKey());
    const timer = setInterval(checkDay, 30000);
    document.addEventListener('visibilitychange', checkDay);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', checkDay);
    };
  }, []);
  const today = book.days[day];
  const drafts = book.drafts.filter((d) => d.planDay !== day);
  const [report, setReport] = useState(false);
  return (
    <section className="notebook">
      <div className="book-heading">
        <h2 className="kuaile">我的学习册</h2>
        <span>今天听写了 {today?.written.length || 0} 个字 · 跟写 {today?.trace || 0} 次</span>
      </div>
      <div className="tabs">
        <button className={'tab' + (!report ? ' active' : '')} aria-pressed={!report} onClick={() => setReport(false)}>我的练习</button>
        <button className={'tab' + (report ? ' active' : '')} aria-pressed={report} onClick={() => setReport(true)}>家长报告</button>
      </div>
      {report ? <Report book={book} day={day} /> : <>
      <DailyPlan {...{ book, scope, day, onStart, onBrowse, onPrint, update }} />
      {!!drafts.length && <article className="card resume">
        <h3>接着上次写</h3>
        {drafts.map((draft) => (
          <div className="resume-row" key={draft.id}>
            <div><b>{draft.title}</b><p>已完成 {draft.results.length} / {draft.items.length} 题</p></div>
            <button className="btn sky" onClick={() => onStart(draft)}>继续听写</button>
          </div>
        ))}
        <small>保留最近 5 组进度，从下一道未完成的题继续。</small>
      </article>}
      <article className="card mistakes">
        <div className="book-heading">
          <h3>错字本</h3>
          {book.last && <button className="chip" onClick={() => onStart(book.last)}>上次听写小结</button>}
        </div>
        <p>写错、修正或看过提示的字会留下来。下次独立写对，就可以从这里毕业啦。</p>
        <div className="tabs">
          {[['all', '全部待练', needs.length], ['errors', '错字', needs.filter((e) => e.needsWork).length],
            ['skips', '仅跳过', needs.filter((e) => !e.needsWork).length]].map(([key, label, n]) =>
            <button key={key} className={'tab' + (filter === key ? ' active' : '')} aria-pressed={filter === key}
              onClick={() => setFilter(key)}>{label} {n}</button>)}
        </div>
        {entries.length ? <>
          <div className="book-actions">
            <button className="btn red" onClick={() => onStart(practice)}>只练这 {entries.length} 个</button>
            <button className="btn" onClick={() => onPrint(practice)}>打印所选字帖</button>
          </div>
          <div className="review-grid">
            {entries.map((e) => (
              <button className="review-item" key={itemKey(e)} onClick={() => onSelect(e.ch, e.volume)}>
                <strong>{e.ch}</strong>
                <span>{teachingFor(e.ch, e.volume).py || generated.readings[e.ch]?.[0]} {categories[e.status]}</span>
                <small>{volumes.find((v) => v.key === e.volume)?.name || '单字练习'} {e.lesson}</small>
              </button>
            ))}
          </div>
        </> : <div className="empty-book">
          <span>{needs.length ? '这一组暂时没有字。' : '还没有待练字，去课本挑一课吧！'}</span>
          <button className="chip" onClick={onBrowse}>去选课 →</button>
        </div>}
      </article>
      </>}
      <div className="book-privacy">
        <small>{temporary ? '当前仅能临时记录，请勿刷新。' : '进度只保存在本浏览器，清除网站数据会丢失记录。'}</small>
        <button className="tab" onClick={() => setConfirm(true)}>清空学习记录</button>
      </div>
      {confirm && <ClearBook onClose={() => setConfirm(false)} onClear={() => { setConfirm(false); onClear(); }} />}
    </section>
  );
}
