import { useCallback, useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { GRID_LINES, WRITER_STYLE } from './TianGrid';
import { loadCharData } from '../lib/charData';
import { analyze, loadWords, withWords } from '../lib/dict';
import { prefetchSpeech, speak } from '../lib/speech';

const PASS_MISTAKES = 1; // 一个字出错不超过 1 笔算「一次写对」

/* 听写一课：全屏田字格逐字进行，结束给小结 */
export default function Dictation({ title, chars, onClose, onPick }) {
  const targetRef = useRef(null);
  const writerRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState([]); // { ch, mistakes, skipped }
  const [flash, setFlash] = useState('');
  const [size, setSize] = useState(300);
  const sizeRef = useRef(300);
  sizeRef.current = size;
  const promptRef = useRef({}); // ch -> 播报文本
  const done = index >= chars.length;
  const ch = chars[index];

  useEffect(() => {
    const fit = () => setSize(Math.max(220, Math.min(window.innerWidth - 32, window.innerHeight * 0.62)));
    fit();
    window.addEventListener('resize', fit);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('resize', fit); document.body.style.overflow = ''; };
  }, []);

  /* 播报「字 + 组词」：单字 TTS 只读默认音，带上默认读音的组词更清楚 */
  const promptFor = useCallback(async (c) => {
    if (!promptRef.current[c]) {
      const { firstWord } = withWords(analyze(c), await loadWords(c));
      promptRef.current[c] = firstWord ? `${c}。${firstWord}的${c}` : `请写：${c}`;
    }
    return promptRef.current[c];
  }, []);
  const say = useCallback(() => { if (ch) promptFor(ch).then(speak); }, [ch, promptFor]);

  // 预热下一个字的语音
  useEffect(() => {
    const next = chars[index + 1];
    if (next) promptFor(next).then((t) => prefetchSpeech([t]));
  }, [index, chars, promptFor]);

  const finish = useCallback((mistakes, skipped) => {
    setFlash('');
    setResults((r) => [...r, { ch, mistakes, skipped }]);
    setIndex((i) => i + 1);
  }, [ch]);

  useEffect(() => {
    if (done || !targetRef.current) return undefined;
    const target = targetRef.current;
    target.innerHTML = '';
    const inner = sizeRef.current - 8;
    let alive = true;
    const writer = HanziWriter.create(target, ch, {
      ...WRITER_STYLE,
      width: inner, height: inner, padding: Math.round(inner * 0.106),
      showCharacter: false, showOutline: false, showHintAfterMisses: 3,
      charDataLoader: (c, onComplete) => {
        loadCharData(c).then(onComplete).catch(() => {
          if (alive) { setFlash(`「${c}」没有笔画数据，跳过`); setTimeout(() => alive && finish(0, true), 900); }
        });
      },
    });
    writerRef.current = writer;
    writer.quiz({
      onComplete: ({ totalMistakes }) => {
        if (!alive) return;
        setFlash(totalMistakes <= PASS_MISTAKES ? '🎉 太棒了！' : '👌 写完了');
        speak(totalMistakes <= PASS_MISTAKES ? '太棒了' : '写完了');
        setTimeout(() => { if (alive) { setFlash(''); finish(totalMistakes, false); } }, 1300);
      },
    });
    const t = setTimeout(say, 300);
    return () => { alive = false; clearTimeout(t); writerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, done]);

  // 旋转/工具栏引起的尺寸变化只缩放，不能重建（重建会清掉写到一半的进度和错笔数）
  useEffect(() => {
    const inner = size - 8;
    try {
      writerRef.current?.updateDimensions({ width: inner, height: inner, padding: Math.round(inner * 0.106) });
    } catch { /* 实例尚未就绪时忽略 */ }
  }, [size]);

  if (done) {
    const right = results.filter((r) => !r.skipped && r.mistakes <= PASS_MISTAKES);
    const wrong = results.filter((r) => r.skipped || r.mistakes > PASS_MISTAKES);
    return (
      <div className="dictation">
        <div className="dictation-head">
          <span className="kuaile">🎧 {title}</span>
          <button className="btn" onClick={onClose}>✕ 关闭</button>
        </div>
        <div className="card dictation-summary">
          <h3 className="kuaile">听写完成！</h3>
          <p>共 {chars.length} 个字，一次写对 <b>{right.length}</b> 个{wrong.length ? `，还有 ${wrong.length} 个要再练练：` : '，全对！'}</p>
          {wrong.length > 0 && (
            <div className="chips">
              {wrong.map((r) => (
                <span key={r.ch} className="chip radical-char" onClick={() => onPick(r.ch)}>
                  {r.ch}<small>{r.skipped ? '跳过' : `错 ${r.mistakes} 笔`}</small>
                </span>
              ))}
            </div>
          )}
          <div className="controls">
            <button className="btn red" onClick={() => { setResults([]); setIndex(0); }}>🔁 再听写一遍</button>
            <button className="btn" onClick={onClose}>回到课本</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="dictation">
      <div className="dictation-head">
        <span className="kuaile">🎧 {title} · 第 {index + 1} / {chars.length} 个</span>
        <button className="btn" onClick={onClose}>✕ 退出</button>
      </div>
      <div className="tian quizzing" style={{ width: size, height: size }}>
        {GRID_LINES}
        <div ref={targetRef} className="writer-target" />
        {flash && <div className="celebrate"><span>{flash}</span></div>}
      </div>
      <div className="controls">
        <button className="btn sky" onClick={say}>🔊 再听一遍</button>
        <button className="btn" onClick={() => finish(0, true)}>⏭ 跳过</button>
      </div>
    </div>
  );
}
