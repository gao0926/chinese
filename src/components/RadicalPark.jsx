import { useEffect, useRef, useState } from 'react';
import { createWriter } from '../lib/writer';
import { GRID_LINES, WRITER_STYLE } from './TianGrid';
import { RADICALS, teachingStrokes } from '../data/radicals';
import generated from '../data/generated.json';
import volumes from '../data/gradeLists.json';
import { loadCharData } from '../lib/charData';
import { strokeNamesOf } from '../lib/dict';
import { speak, stopSpeech } from '../lib/speech';

const WRITE_SET = new Set(volumes.flatMap((v) => v.write));
const READ_SET = new Set(volumes.flatMap((v) => v.read));
const MAX_RELATED = 16;

/* 课本要求会写的字排前面，其次会认的，再其他常用字 */
function relatedOf(r) {
  if (r.related) return [...r.related];
  const list = generated.radicalIndex[r.key || r.g] || [];
  const rank = (c) => (WRITE_SET.has(c) ? 0 : READ_SET.has(c) ? 1 : 2);
  return [...list].sort((a, b) => rank(a) - rank(b)).slice(0, MAX_RELATED);
}

/* 例字小田字格：先红色逐笔演示偏旁部分（配笔画名朗读），再显示整字 */
function RadicalDemo({ char }) {
  const targetRef = useRef(null);
  const writerRef = useRef(null);
  const dataRef = useRef(null);
  const tokenRef = useRef(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const target = targetRef.current;
    target.innerHTML = '';
    tokenRef.current++;
    let alive = true;
    setFailed(false);
    writerRef.current = createWriter(target, char, {
      ...WRITER_STYLE,
      width: 132, height: 132, padding: 14,
      strokeAnimationSpeed: 0.9, delayBetweenStrokes: 350,
      charDataLoader: async (c) => {
        const data = await loadCharData(c);
        const radStrokes = teachingStrokes(c, data.strokes.length);
        if (!radStrokes.length) throw new Error('缺少偏旁标注');
        const demo = { ...data, radStrokes };
        if (alive) dataRef.current = demo;
        return demo;
      },
      onLoadCharDataError: () => { if (alive) setFailed(true); },
    });
    return () => { alive = false; tokenRef.current++; writerRef.current?.dispose(); writerRef.current = null; stopSpeech(); };
  }, [char]);

  const play = async () => {
    const writer = writerRef.current;
    const rad = dataRef.current?.radStrokes;
    const token = ++tokenRef.current;
    if (!writer || !rad?.length) return;
    const names = strokeNamesOf(char);
    writer.hideCharacter();
    for (const i of rad) {
      if (token !== tokenRef.current) return;
      const spoken = names.length === dataRef.current.strokes.length && names[i] ? speak(names[i]) : Promise.resolve();
      await new Promise((done) => writer.animateStroke(i, { onComplete: done }));
      await spoken;
    }
    // 偏旁写完，浮现整字，看它在字里的位置
    if (token === tokenRef.current) setTimeout(() => token === tokenRef.current && writer.showCharacter(), 500);
  };

  return (
    <div className="radical-demo">
      <button className="tian mini" onClick={play} aria-label={`播放${char}的偏旁笔顺`}>
        {GRID_LINES}
        <div ref={targetRef} className="writer-target" />
        {failed && <span className="empty-note demo-failed">笔画数据加载失败</span>}
      </button>
      <span className="demo-char">{char}</span>
    </div>
  );
}

export default function RadicalPark({ onSelect, active }) {
  const [picked, setPicked] = useState(null);
  const detailRef = useRef(null);
  const related = picked ? relatedOf(picked) : [];
  const exWithRad = picked ? [...picked.ex] : [];

  // 网格很高，展开详情时把详情卡滚进视野
  useEffect(() => {
    if (picked) detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [picked]);

  return (
    <section className="browse radical-park">
      <div className="browse-head">
        <h2>偏旁乐园<em>·</em>认一认，写一写</h2>
      </div>
      <div className="radical-grid">
        {RADICALS.map((r) => (
          <button
            aria-pressed={picked === r}
            key={r.name}
            className={'radical-cell' + (picked === r ? ' current' : '')}
            onClick={() => setPicked(picked === r ? null : r)}
          >
            <span className="rg kuaile">{r.g}</span>
            <span className="rn">{r.name}</span>
          </button>
        ))}
      </div>
      {active && picked && (
        <div className="card radical-detail" ref={detailRef}>
          <div className="radical-title">
            <span className="rg-big kuaile">{picked.g}</span>
            <div>
              <h3 className="kuaile">{picked.name}</h3>
              <p className="radical-tip">✍️ {picked.tip}</p>
            </div>
          </div>
          <div className="radical-demos">
            {exWithRad.map((c) => <RadicalDemo key={picked.name + c} char={c} />)}
            <span className="demo-hint">点田字格：红色部分就是{picked.name}，看看它怎么写</span>
          </div>
          {related.length > 0 && (
            <div className="section">
              <h3><span className="dot" style={{ background: 'var(--red)' }} />{picked.related ? `带${picked.name}的字` : `部首索引 · ${picked.key || picked.g}`}（点一个学一个）</h3>
              <div className="chips">
                {related.map((c) => (
                  <button key={c} className="chip radical-char" onClick={() => onSelect(c)}>{c}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
