import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FEELINGS } from '../lib/review';
import { createWriter } from '../lib/writer';
import { categories, outcome, questionOf, summarize, toReview } from '../lib/practice';
import { GRID_LINES, WRITER_STYLE } from './TianGrid';
import { loadCharData } from '../lib/charData';
import { dictationPrompt } from '../lib/dict';
import { prefetchSpeech, speak, stopSpeech } from '../lib/speech';

const PASS_MISTAKES = 1;

// 每次换题都创建新的 Question；仅本题能更新提示、成绩和翻页计时器。
function Question({ ch, volume, onResult, onNext }) {
  const targetRef = useRef(null);
  const writerRef = useRef(null);
  const settled = useRef(false);
  const hinted = useRef(false);
  const stroke = useRef(0);
  const [usedHint, setUsedHint] = useState(false);
  const nextTimer = useRef(null);
  const promptSeq = useRef(0);
  const [flash, setFlash] = useState('');
  const [speechFailed, setSpeechFailed] = useState(false);
  const [missing, setMissing] = useState(false);
  const [retry, setRetry] = useState(0);
  const [large, setLarge] = useState(false);
  const [size, setSize] = useState(300);

  useLayoutEffect(() => {
    const fit = () => setSize(Math.max(200, large
      ? Math.min(window.innerWidth, window.innerHeight) - 16
      : Math.min(window.innerWidth - 32, window.innerHeight * 0.62)));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [large]);

  const say = useCallback(async () => {
    if (settled.current) return;
    const id = ++promptSeq.current;
    setSpeechFailed(false);
    const text = await dictationPrompt(ch, volume);
    if (id !== promptSeq.current || settled.current) return;
    const played = await speak(text);
    if (id === promptSeq.current && !settled.current) setSpeechFailed(played === false);
  }, [ch, volume]);

  const finish = useCallback((mistakes, skipped, unavailable = false) => {
    if (settled.current) return;
    settled.current = true;
    promptSeq.current++;
    stopSpeech();
    onResult({ mistakes, skipped, unavailable, hinted: hinted.current });
    if (skipped || unavailable) {
      onNext();
      return;
    }
    setLarge(false);
    setSpeechFailed(false);
    const pass = mistakes <= PASS_MISTAKES;
    setFlash(pass ? '🎉 太棒了！' : '👌 写完了');
    speak(pass ? '太棒了' : '写完了');
    nextTimer.current = setTimeout(onNext, 1300);
  }, [ch, onResult, onNext]);

  useEffect(() => {
    const target = targetRef.current;
    const inner = target.clientWidth;
    let alive = true;
    target.replaceChildren();
    const writer = createWriter(target, ch, {
      ...WRITER_STYLE,
      width: inner, height: inner, padding: Math.round(inner * 0.106),
      showCharacter: false, showOutline: false, showHintAfterMisses: 3,
      charDataLoader: loadCharData,
      onLoadCharDataError: () => { if (alive) { setMissing(true); setLarge(false); } },
    });
    writerRef.current = writer;
    writer.quiz({
      onCorrectStroke: ({ strokeNum }) => { stroke.current = strokeNum + 1; },
      onMistake: ({ mistakesOnStroke }) => {
        if (alive && mistakesOnStroke >= 3) { hinted.current = true; setUsedHint(true); }
      },
      onComplete: ({ totalMistakes }) => { if (alive) finish(totalMistakes, false); },
    });
    const timer = setTimeout(say, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(nextTimer.current);
      promptSeq.current++;
      stopSpeech();
      writer.dispose();
      writerRef.current = null;
    };
  }, [ch, finish, say, retry]);

  // 缩放保留已写笔画和错笔数。
  useEffect(() => {
    const inner = size - 8;
    if (!missing) writerRef.current?.updateDimensions({ width: inner, height: inner, padding: Math.round(inner * 0.106) });
  }, [size, missing]);

  return (
    <>
      {large && <div className="fs-backdrop" />}
      <div className={'tian quizzing' + (large ? ' fullscreen' : '')} style={{ width: size, height: size }}>
        {GRID_LINES}
        <div ref={targetRef} className="writer-target" />
        {!flash && (!missing || large) && <button className="tian-fab" onClick={() => setLarge(!large)}>{large ? '退出放大' : '放大写'}</button>}
        {flash && <div role="status" className="celebrate"><span>{flash}</span></div>}
      </div>
      {missing && <p role="alert">笔画加载失败，重试或略过本题，不计入错字。</p>}
      {speechFailed && !missing && <p role="alert">暂时无法朗读，请重听或由家长报字。也可以跳过，稍后再练。</p>}
      <div className="controls">
        {missing
          ? <button className="btn sky" onClick={() => { setMissing(false); setRetry((n) => n + 1); }}>重新加载</button>
          : <button className="btn sky" disabled={!!flash} onClick={say}>🔊 再听一遍</button>}
        {!missing && <button className="btn" disabled={!!flash} onClick={() => {
          hinted.current = true;
          setUsedHint(true);
          writerRef.current?.highlightStroke(stroke.current);
        }}>{usedHint ? '再提示一笔' : '提示一笔'}</button>}
        <button className="btn" disabled={!!flash} onClick={() => finish(0, !missing, missing)}>⏭ 跳过</button>
      </div>
    </>
  );
}

function Summary({ task, results, onStart, onPrint, onPick, onClose, feedback, onFeedback }) {
  const counts = summarize(results);
  const review = results.filter(toReview).map(questionOf);
  const retry = results.filter((r) => r.unavailable).map(questionOf);
  const original = { title: task.title, items: task.items, segmented: task.segmented, single: task.single };
  return (
    <div className="card dictation-summary">
      <h3 className="kuaile">听写完成！</h3>
      <p>共 {results.length} 个字{counts.right === results.length && '，全对！'}</p>
      <div className="score-list">
        {Object.entries(categories).map(([key, name]) =>
          <span key={key}>{name} <b>{counts[key]}</b></span>)}
      </div>
      <div className="chips">
        {results.map((r, i) => (
          <button key={i} className={'chip radical-char ' + outcome(r)} onClick={() => onPick(r, results)}>
            {r.ch}<small>{categories[outcome(r)]}</small>
          </button>
        ))}
      </div>
      <div className="controls">
        {!!review.length && <>
          <button className="btn red" onClick={() => onStart({ title: '待练字', items: review })}>只练这 {review.length} 个</button>
          <button className="btn" onClick={() => onPrint({ title: '待练字', items: review })}>打印待练字</button>
        </>}
        {!!retry.length && <button className="btn" onClick={() => onStart({ title: '重新加载', items: retry })}>重试未加载的 {retry.length} 个</button>}
        <button className="btn sky" onClick={() => onStart(original)}>🔁 再听写一遍</button>
        <button className="btn" onClick={onClose}>返回</button>
      </div>
      {counts.unavailable < results.length && <div className="feedback">
        <strong>这次写起来怎么样？</strong>
        <div className="tabs">
          {Object.entries(FEELINGS).map(([key, label]) => {
            const selected = feedback?.task === task.id && feedback.value === key;
            return <button key={key} aria-pressed={selected} className={'tab' + (selected ? ' active' : '')}
              onClick={() => onFeedback(key)}>{label}</button>;
          })}
        </div>
        <small role="status">{feedback?.task === task.id ? '已选“' + FEELINGS[feedback.value] + '”。' : ''}
          学习册会在自动搭配时参考你的感受。</small>
      </div>}
    </div>
  );
}

export default function Dictation({ task, onClose, onPick, onPrint, onStart, onRecord, feedback, onFeedback, temporary }) {
  const { title, items, single } = task;
  const modal = useRef(null);
  const [index, setIndex] = useState(task.results?.length ?? 0);
  const [results, setResults] = useState(task.results || []);
  const answers = useRef(results);
  const [breakAt, setBreakAt] = useState(null);
  const item = items[index];
  const done = !item;
  const record = useCallback((result) => {
    const answer = { ...item, ...result };
    answers.current = [...answers.current, answer];
    setResults(answers.current);
    onRecord(task, answers.current);
  }, [task, item, onRecord]);
  const next = useCallback(() => {
    const upcoming = items[index + 1];
    if (task.segmented && upcoming && upcoming.lesson !== item.lesson) setBreakAt(item.lesson);
    setIndex(index + 1);
  }, [task, items, index, item]);

  useLayoutEffect(() => {
    const dialog = modal.current;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    const upcoming = items[index + 1];
    if (!upcoming) return;
    let alive = true;
    dictationPrompt(upcoming.ch, upcoming.volume).then((text) => { if (alive) prefetchSpeech([text]); });
    return () => { alive = false; };
  }, [index, items]);

  return (
    <dialog ref={modal} aria-label={title} className="dictation" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="dictation-head">
        <span className="kuaile">🎧 {title}{!done && !single && ` · 第 ${index + 1} / ${items.length} 个`}</span>
        <button className="btn" onClick={onClose}>✕ {done ? '关闭' : results.length && !temporary ? '保存退出' : '退出'}</button>
      </div>
      {temporary && <small role="status">仅本页保留进度，请勿刷新。</small>}
      {done ? (
        <Summary {...{ task, results, onStart, onPrint, onPick, onClose, feedback, onFeedback }} />
      ) : breakAt ? (
        <div className="card dictation-summary">
          <h3>{breakAt} 练完啦！</h3>
          <p>本册已完成 {index} / {items.length} 题。休息一下，下一课是{item.lesson}。</p>
          <button className="btn green" onClick={() => setBreakAt(null)}>继续下一课</button>
          <button className="btn" onClick={onClose}>稍后去学习册继续</button>
        </div>
      ) : (
        <Question key={index} {...item} onResult={record} onNext={next} />
      )}
    </dialog>
  );
}
