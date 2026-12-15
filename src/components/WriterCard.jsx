import { useCallback, useEffect, useRef, useState } from 'react';
import { createWriter as mountWriter } from '../lib/writer';
import { strokeNamesOf } from '../lib/dict';
import { loadCharData } from '../lib/charData';
import { prefetchSpeech, speak, stopSpeech } from '../lib/speech';
import { GRID_LINES, WRITER_STYLE } from './TianGrid';

const SPEEDS = {
  slow: { anim: 0.5, delay: 700 },
  normal: { anim: 1, delay: 350 },
  fast: { anim: 2.5, delay: 120 },
};

export default function WriterCard({ char, active, onNotFound, onDictate, reading, example, onTraceDone }) {
  const cardRef = useRef(null);
  const tianRef = useRef(null);
  const targetRef = useRef(null);
  const writerRef = useRef(null);
  const playTokenRef = useRef(0);
  const exitTimer = useRef(null);
  const modeRef = useRef('view');
  const speedRef = useRef('normal');
  const strokesRef = useRef([]);

  const [mode, _setMode] = useState('view'); // view | trace
  const [fullscreen, setFullscreen] = useState(false);
  const [speed, setSpeed] = useState('normal');
  const [label, setLabel] = useState('');
  const [strokes, setStrokes] = useState([]);
  const [names, setNames] = useState([]);
  const [strokesMissing, setStrokesMissing] = useState(false);
  const [celebrating, setCelebrating] = useState(false);

  const setMode = (m) => { modeRef.current = m; _setMode(m); };
  speedRef.current = speed;

  const tianSize = useCallback(() => {
    const card = cardRef.current;
    return Math.max(220, Math.min(320, (card ? card.clientWidth : 372) - 52));
  }, []);

  const createWriter = useCallback((ch) => {
    playTokenRef.current++;
    const target = targetRef.current;
    if (!target) return;
    writerRef.current?.dispose();
    target.innerHTML = '';
    const size = tianSize();
    tianRef.current.style.width = size + 'px';
    tianRef.current.style.height = size + 'px';
    const inner = size - 8; // 减去红色边框
    const sp = SPEEDS[speedRef.current];
    const writer = mountWriter(target, ch, {
      ...WRITER_STYLE,
      width: inner, height: inner, padding: Math.round(inner * 0.106),
      strokeAnimationSpeed: sp.anim, delayBetweenStrokes: sp.delay,
      showHintAfterMisses: 2,
      charDataLoader: loadCharData,
      onLoadCharDataError: () => {
        if (writer === writerRef.current) onNotFound('没有找到「' + ch + '」的笔画数据');
      },
    });
    writerRef.current = writer;
  }, [tianSize, onNotFound]);

  /* ── 逐笔播放（笔画名称显示 + 朗读）── */
  const playOrder = useCallback(() => {
    const writer = writerRef.current;
    const total = strokesRef.current.length;
    if (!writer || total === 0) return;
    const token = ++playTokenRef.current;
    const nameList = strokeNamesOf(char);
    const useNames = nameList.length === total;
    writer.hideCharacter();
    const step = (i) => {
      if (token !== playTokenRef.current) return;
      if (i >= total) {
        setLabel(`写完啦！一共 ${total} 笔 👏`);
        return;
      }
      setLabel(useNames ? `第 ${i + 1} 笔 · ${nameList[i]}` : `第 ${i + 1} 笔`);
      // 笔画名读完 1～2 秒，短笔画的动画几百毫秒就结束：动画和语音都完成了才进下一笔，否则语音会被下一句掐掉
      const spoken = speak(useNames ? nameList[i] : `第${i + 1}笔`);
      writer.animateStroke(i, {
        onComplete: () => spoken.then(() => {
          if (token !== playTokenRef.current) return;
          setTimeout(() => step(i + 1), SPEEDS[speedRef.current].delay);
        }),
      });
    };
    setTimeout(() => step(0), 250);
  }, [char]);

  const exitMode = useCallback(() => {
    clearTimeout(exitTimer.current);
    setCelebrating(false);
    stopSpeech();
    setMode('view');
    setFullscreen(false);
    setLabel('');
    createWriter(char);
  }, [char, createWriter]);

  /* 全屏大格：原地缩放同一个书写实例，练习进度不丢 */
  const applySize = useCallback((fs) => {
    const tian = tianRef.current;
    if (!tian) return;
    const size = fs
      ? Math.min(window.innerWidth, window.innerHeight) - 16
      : tianSize();
    tian.style.width = size + 'px';
    tian.style.height = size + 'px';
    const inner = size - 8;
    try {
      writerRef.current?.updateDimensions({
        width: inner, height: inner, padding: Math.round(inner * 0.106),
      });
    } catch { /* 旧实例尚未就绪时忽略 */ }
  }, [tianSize]);

  useEffect(() => {
    document.body.style.overflow = fullscreen ? 'hidden' : '';
    applySize(fullscreen);
    return () => { document.body.style.overflow = ''; };
  }, [fullscreen, applySize]);

  /* ── 切换汉字 ── */
  useEffect(() => {
    if (!active) return;
    setCelebrating(false);
    setFullscreen(false);
    setMode('view');
    setLabel('');
    setStrokes([]);
    setStrokesMissing(false);
    const nameList = strokeNamesOf(char);
    setNames(nameList);
    prefetchSpeech([...new Set(nameList)].concat('太棒了')); // 笔画名语音预热
    strokesRef.current = [];
    createWriter(char);
    let alive = true;
    let autoPlay;
    loadCharData(char)
      .then((data) => {
        if (!alive) return;
        strokesRef.current = data.strokes;
        setStrokes(data.strokes);
        const token = playTokenRef.current;
        autoPlay = setTimeout(() => {
          if (alive && modeRef.current === 'view' && token === playTokenRef.current) playOrder();
        }, 350);
      })
      .catch(() => alive && setStrokesMissing(true));
    return () => {
      alive = false;
      playTokenRef.current++;
      clearTimeout(autoPlay);
      clearTimeout(exitTimer.current);
      writerRef.current?.dispose();
      writerRef.current = null;
      stopSpeech();
    };
  }, [active, char, createWriter, playOrder]);

  /* ── 速度变化 / 窗口尺寸变化时重建 ── */
  useEffect(() => {
    if (modeRef.current === 'view' && strokesRef.current.length) createWriter(char);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speed]);
  useEffect(() => {
    if (!active) return;
    let tm;
    const onResize = () => {
      clearTimeout(tm);
      tm = setTimeout(() => {
        if (fullscreen) { applySize(true); return; }
        if (modeRef.current === 'view' && tianRef.current
          && tianRef.current.offsetWidth !== tianSize()) createWriter(char);
      }, 250);
    };
    window.addEventListener('resize', onResize);
    return () => { clearTimeout(tm); window.removeEventListener('resize', onResize); };
  }, [active, char, createWriter, tianSize, fullscreen, applySize]);

  /* ── 控件 ── */
  const onPlay = () => {
    if (modeRef.current !== 'view') exitMode();
    playOrder();
  };
  const onTrace = () => {
    if (modeRef.current === 'trace') { exitMode(); return; }
    stopSpeech();
    setMode('trace');
    setLabel('');
    const token = ++playTokenRef.current;
    writerRef.current.quiz({
      onComplete: () => {
        if (token !== playTokenRef.current) return;
        setCelebrating(true);
        onTraceDone();
        speak('太棒了');
        exitTimer.current = setTimeout(() => {
          if (token === playTokenRef.current) exitMode();
        }, 1800);
      },
    });
  };

  const useNames = names.length === strokes.length;

  return (
    <div className="card grid-wrap" ref={cardRef}>
      {fullscreen && <div className="fs-backdrop" />}
      <div className="reading-line">
        <strong>{char}</strong>
        {reading ? <span>{reading}</span> : <small>暂未收录读音</small>}
        {example && <button className="chip" onClick={() => speak(example)}>🔊 {example}</button>}
      </div>
      <div
        className={'tian' + (mode !== 'view' ? ' quizzing' : '') + (fullscreen ? ' fullscreen' : '')}
        ref={tianRef}
      >
        {GRID_LINES}
        <div ref={targetRef} className="writer-target" />
        {mode !== 'view' && !fullscreen && (
          <button className="tian-fab" onClick={() => setFullscreen(true)}>⛶ 放大写</button>
        )}
        {fullscreen && (
          <button className="tian-fab" onClick={() => setFullscreen(false)}>✕ 退出放大</button>
        )}
        {celebrating && (
          <div className="celebrate"><span>🎉 太棒了！</span></div>
        )}
      </div>
      <div className="stroke-label">{mode === 'trace' ? '✏️ 沿着轮廓，按笔顺写一写' : label || ' '}</div>
      <div className="controls">
        <button className="btn red" disabled={!strokes.length} onClick={onPlay}>▶ 播放笔顺</button>
        <button className={'btn green' + (mode === 'trace' ? ' toggled' : '')} disabled={!strokes.length} onClick={onTrace}>✏️ 跟写练习</button>
        <button className="btn sky" onClick={onDictate}>🎧 听写挑战</button>
        <select aria-label="笔顺速度" className="btn" value={speed} onChange={(e) => setSpeed(e.target.value)}>
          <option value="slow">🐢 慢速</option>
          <option value="normal">🐰 正常</option>
          <option value="fast">🚀 快速</option>
        </select>
      </div>
      <div className="order-title">笔顺分解 · 共 <span>{strokesMissing ? '?' : strokes.length}</span> 笔</div>
      <div className="order-strip">
        {strokesMissing && <span className="empty-note">没有找到这个字的笔顺数据</span>}
        {strokes.map((_, i) => (
          <div className="order-item" key={i}>
            <div className="order-cell">
              <svg viewBox="0 0 1024 1024" width="100%" height="100%">
                <g transform="translate(0, 900) scale(1, -1)">
                  {strokes.slice(0, i + 1).map((d, j) => (
                    <path key={j} d={d} fill={j === i ? '#E14B3B' : '#B7A99D'} />
                  ))}
                </g>
              </svg>
              <span className="num">{i + 1}</span>
            </div>
            <span className="order-name">{useNames ? names[i] : ' '}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
