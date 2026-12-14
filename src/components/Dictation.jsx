import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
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
    onResult({ ch, mistakes, skipped, unavailable });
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
    const writer = HanziWriter.create(target, ch, {
      ...WRITER_STYLE,
      width: inner, height: inner, padding: Math.round(inner * 0.106),
      showCharacter: false, showOutline: false, showHintAfterMisses: 3,
      charDataLoader: loadCharData,
      onLoadCharDataError: () => { if (alive) setMissing(true); },
    });
    writerRef.current = writer;
    writer.quiz({
      onComplete: ({ totalMistakes }) => { if (alive) finish(totalMistakes, false); },
    });
    const timer = setTimeout(say, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
      clearTimeout(nextTimer.current);
      promptSeq.current++;
      stopSpeech();
      writer.cancelQuiz();
      writerRef.current = null;
    };
  }, [ch, finish, say, retry]);

  // 缩放保留已写笔画和错笔数。
  useEffect(() => {
    const inner = size - 8;
    writerRef.current?.updateDimensions({ width: inner, height: inner, padding: Math.round(inner * 0.106) });
  }, [size]);

  return (
    <>
      {large && <div className="fs-backdrop" />}
      <div className={'tian quizzing' + (large ? ' fullscreen' : '')} style={{ width: size, height: size }}>
        {GRID_LINES}
        <div ref={targetRef} className="writer-target" />
        {!flash && <button className="tian-fab" onClick={() => setLarge(!large)}>{large ? '退出放大' : '放大写'}</button>}
        {flash && <div role="status" className="celebrate"><span>{flash}</span></div>}
      </div>
      {missing && <p role="alert">笔画加载失败，重试或略过本题，不计入错字。</p>}
      {speechFailed && !missing && <p role="alert">暂时无法朗读，请重听或由家长报字。也可以跳过，稍后再练。</p>}
      <div className="controls">
        {missing
          ? <button className="btn sky" onClick={() => { setMissing(false); setRetry((n) => n + 1); }}>重新加载</button>
          : <button className="btn sky" disabled={!!flash} onClick={say}>🔊 再听一遍</button>}
        <button className="btn" disabled={!!flash} onClick={() => finish(0, !missing, missing)}>⏭ 跳过</button>
      </div>
    </>
  );
}

export default function Dictation({ title, chars, volume, single, onClose, onPick }) {
  const modal = useRef(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState([]);
  const done = index >= chars.length;
  const record = useCallback((result) => setResults((list) => [...list, result]), []);
  const next = useCallback(() => setIndex((i) => i + 1), []);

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
    const upcoming = chars[index + 1];
    if (!upcoming) return;
    let alive = true;
    dictationPrompt(upcoming, volume).then((text) => { if (alive) prefetchSpeech([text]); });
    return () => { alive = false; };
  }, [index, chars, volume]);

  const right = results.filter((r) => !r.skipped && !r.unavailable && !r.mistakes);
  const corrected = results.filter((r) => r.mistakes > 0 && r.mistakes <= PASS_MISTAKES);
  const wrong = results.filter((r) => r.skipped || r.mistakes > PASS_MISTAKES);
  const missing = results.filter((r) => r.unavailable);

  return (
    <dialog ref={modal} aria-label={title} className="dictation" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="dictation-head">
        <span className="kuaile">🎧 {title}{!done && !single && ` · 第 ${index + 1} / ${chars.length} 个`}</span>
        <button className="btn" onClick={onClose}>✕ {done ? '关闭' : '退出'}</button>
      </div>
      {done ? (
        <div className="card dictation-summary">
          <h3 className="kuaile">听写完成！</h3>
          <p>共 {chars.length} 个字，一次写对 <b>{right.length}</b> 个
            {corrected.length > 0 && `，修正后完成 ${corrected.length} 个`}
            {missing.length > 0 && `，未加载 ${missing.length} 个`}
            {wrong.length > 0 && `，还有 ${wrong.length} 个要再练练`}
            {right.length === chars.length && '，全对！'}
          </p>
          {(wrong.length > 0 || missing.length > 0) && (
            <div className="chips">
              {[...wrong, ...missing].map((r) => (
                <button key={r.ch} className="chip radical-char" onClick={() => onPick(r.ch)}>
                  {r.ch}<small>{r.unavailable ? '未加载' : r.skipped ? '跳过' : `试错 ${r.mistakes} 次`}</small>
                </button>
              ))}
            </div>
          )}
          <div className="controls">
            <button className="btn red" onClick={() => { setResults([]); setIndex(0); }}>🔁 再听写一遍</button>
            <button className="btn" onClick={onClose}>{single ? '回到查字' : '回到课本'}</button>
          </div>
        </div>
      ) : (
        <Question key={index} ch={chars[index]} volume={volume} onResult={record} onNext={next} />
      )}
    </dialog>
  );
}
