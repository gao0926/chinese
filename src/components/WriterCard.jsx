import { useCallback, useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { strokeNamesOf } from '../lib/dict';
import { loadCharData } from '../lib/charData';
import { prefetchSpeech, speak } from '../lib/speech';

const SPEEDS = {
  slow: { anim: 0.5, delay: 700 },
  normal: { anim: 1, delay: 350 },
  fast: { anim: 2.5, delay: 120 },
};

const GRID_LINES = (
  <svg className="bg" width="100%" height="100%" viewBox="0 0 320 320">
    <line x1="160" y1="8" x2="160" y2="312" stroke="#F0A89E" strokeWidth="2" strokeDasharray="8 6" />
    <line x1="8" y1="160" x2="312" y2="160" stroke="#F0A89E" strokeWidth="2" strokeDasharray="8 6" />
    <line x1="14" y1="14" x2="306" y2="306" stroke="#F8D5CF" strokeWidth="1.5" strokeDasharray="6 8" />
    <line x1="306" y1="14" x2="14" y2="306" stroke="#F8D5CF" strokeWidth="1.5" strokeDasharray="6 8" />
  </svg>
);

export default function WriterCard({ char, firstWord, onNotFound }) {
  const cardRef = useRef(null);
  const tianRef = useRef(null);
  const targetRef = useRef(null);
  const writerRef = useRef(null);
  const playTokenRef = useRef(0);
  const modeRef = useRef('view');
  const speedRef = useRef('normal');
  const strokesRef = useRef([]);

  const [mode, _setMode] = useState('view'); // view | trace | dictate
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

  const createWriter = useCallback((ch, extra) => {
    playTokenRef.current++;
    const target = targetRef.current;
    if (!target) return;
    target.innerHTML = '';
    const size = tianSize();
    tianRef.current.style.width = size + 'px';
    tianRef.current.style.height = size + 'px';
    const inner = size - 8; // 减去红色边框
    const sp = SPEEDS[speedRef.current];
    writerRef.current = HanziWriter.create(target, ch, Object.assign({
      width: inner, height: inner, padding: Math.round(inner * 0.106),
      strokeColor: '#41322B', radicalColor: '#E14B3B',
      outlineColor: '#EBDFCB', drawingColor: '#4D8FD1', drawingWidth: 22,
      strokeAnimationSpeed: sp.anim, delayBetweenStrokes: sp.delay,
      showHintAfterMisses: 2,
      leniency: 1.4, // 放宽笔画判定，适合低龄手部控制
      charDataLoader: (c, onComplete) => {
        loadCharData(c).then(onComplete)
          .catch(() => onNotFound(`哎呀，「${c}」的笔画数据没有找到，换个字试试吧`));
      },
    }, extra || {}));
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
      speak(useNames ? nameList[i] : `第${i + 1}笔`);
      writer.animateStroke(i, {
        onComplete: () => setTimeout(() => step(i + 1), SPEEDS[speedRef.current].delay),
      });
    };
    setTimeout(() => step(0), 250);
  }, [char]);

  const exitMode = useCallback(() => {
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

  const celebrate = useCallback(() => {
    setCelebrating(true);
    speak('太棒了');
    setTimeout(() => setCelebrating(false), 1700);
  }, []);

  const speakDictation = useCallback(() => {
    speak(firstWord ? `${char}。${firstWord}的${char}` : `请写：${char}`);
  }, [char, firstWord]);

  /* ── 切换汉字 ── */
  useEffect(() => {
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
    loadCharData(char)
      .then((data) => {
        if (!alive) return;
        strokesRef.current = data.strokes;
        setStrokes(data.strokes);
        setTimeout(() => {
          if (alive && modeRef.current === 'view') playOrder();
        }, 350);
      })
      .catch(() => alive && setStrokesMissing(true));
    return () => { alive = false; playTokenRef.current++; };
  }, [char, createWriter, playOrder]);

  /* ── 速度变化 / 窗口尺寸变化时重建 ── */
  useEffect(() => {
    if (modeRef.current === 'view' && strokesRef.current.length) createWriter(char);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speed]);
  useEffect(() => {
    let tm;
    const onResize = () => {
      clearTimeout(tm);
      tm = setTimeout(() => {
        if (fullscreen) { applySize(true); return; }
        if (modeRef.current === 'view' && tianRef.current
          && tianRef.current.clientWidth !== tianSize()) createWriter(char);
      }, 250);
    };
    window.addEventListener('resize', onResize);
    return () => { clearTimeout(tm); window.removeEventListener('resize', onResize); };
  }, [char, createWriter, tianSize, fullscreen, applySize]);

  /* ── 控件 ── */
  const onPlay = () => {
    if (modeRef.current !== 'view') exitMode();
    playOrder();
  };
  const onTrace = () => {
    if (modeRef.current === 'trace') { exitMode(); return; }
    if (modeRef.current !== 'view') exitMode();
    setMode('trace');
    setLabel('');
    playTokenRef.current++;
    writerRef.current.quiz({
      onComplete: () => { celebrate(); setTimeout(exitMode, 1800); },
    });
  };
  const onDictate = () => {
    if (modeRef.current === 'dictate') { exitMode(); return; }
    setMode('dictate');
    setLabel('');
    createWriter(char, { showCharacter: false, showOutline: false, showHintAfterMisses: 3 });
    speakDictation();
    writerRef.current.quiz({
      onComplete: () => { celebrate(); setTimeout(exitMode, 1800); },
    });
  };

  const useNames = names.length === strokes.length;

  return (
    <div className="card grid-wrap" ref={cardRef}>
      {fullscreen && <div className="fs-backdrop" />}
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
        <div className="quiz-banner">
          {mode === 'trace' && '✏️ 跟写模式：照着笔顺，在格子里写出来！'}
          {mode === 'dictate' && (
            <>
              🎧 听写挑战：听声音，把字写出来！
              <button className="replay-btn" onClick={speakDictation}>🔊 再听一遍</button>
            </>
          )}
        </div>
        {celebrating && (
          <div className="celebrate"><span>🎉 太棒了！</span></div>
        )}
      </div>
      <div className="stroke-label">{label || ' '}</div>
      <div className="controls">
        <button className="btn red" onClick={onPlay}>▶ 播放笔顺</button>
        <button className={'btn green' + (mode === 'trace' ? ' toggled' : '')} onClick={onTrace}>✏️ 跟写练习</button>
        <button className={'btn sky' + (mode === 'dictate' ? ' toggled' : '')} onClick={onDictate}>🎧 听写挑战</button>
        <select className="btn" value={speed} onChange={(e) => setSpeed(e.target.value)}>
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
