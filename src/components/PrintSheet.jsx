import { teachingFor } from '../data/teaching';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadCharData } from '../lib/charData';
import generated from '../data/generated.json';

const TRACE = 2; // 描红格数
const BLANK = 5; // 空格数

/* 一课的田字格字帖：屏幕上是预览，打印时只剩纸面内容（见 styles.css 的 @media print） */
export default function PrintSheet({ title, items, onClose }) {
  const dialog = useRef(null);
  const [strokes, setStrokes] = useState(null);
  const [retry, setRetry] = useState(0);
  useLayoutEffect(() => {
    const element = dialog.current;
    document.body.classList.add('printing');
    element.showModal();
    return () => {
      element.close();
      document.body.classList.remove('printing');
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const paths = {};
    const chars = [...new Set(items.map((item) => item.ch))];
    async function load() {
      for (let i = 0; i < chars.length && alive; i += 8) {
        await Promise.all(chars.slice(i, i + 8).map(async (ch) => {
          try { paths[ch] = (await loadCharData(ch)).strokes; }
          catch { paths[ch] = null; }
        }));
      }
      if (alive) setStrokes(paths);
    }
    load();
    return () => { alive = false; };
  }, [items, retry]);
  const failed = strokes && Object.keys(strokes).filter((ch) => !strokes[ch]?.length);
  const loaded = failed?.length === 0;

  return (
    <dialog ref={dialog} aria-label="打印预览" className="print-sheet"
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="print-bar">
        <span className="kuaile">🖨 {title} · {items.length} 字</span>
        <div className="controls">
          <button className="btn red" onClick={() => window.print()} disabled={!loaded}>
            {strokes ? '打印 / 存为 PDF' : '笔顺加载中…'}
          </button>
          <button className="btn" onClick={onClose}>✕ 关闭</button>
        </div>
      </div>
      {!!failed?.length && <p role="alert" className="load-error">
        {failed.join('、')} 的笔画未载入，请重试后再打印。
        <button className="chip" onClick={() => { setStrokes(null); setRetry((n) => n + 1); }}>重新加载</button>
      </p>}
      <div className="sheet" aria-busy={!loaded}>
        <h2 className="sheet-title">{title} · 写字表　姓名：＿＿＿＿　日期：＿＿＿＿</h2>
        {items.map(({ ch, volume }, row) => {
          const py = teachingFor(ch, volume).py || generated.readings[ch]?.[0];
          const paths = strokes?.[ch] || [];
          return (
            <div className="sheet-row" key={row}>
              <div className="sheet-cells">
                <div className="tz model"><span className="py">{py}</span>{ch}</div>
                {Array.from({ length: TRACE }, (_, i) => <div className="tz trace" key={'t' + i}>{ch}</div>)}
                {Array.from({ length: BLANK }, (_, i) => <div className="tz" key={'b' + i} />)}
              </div>
              <div className="sheet-order">
                {/* 每条笔画路径只定义一次，累积帧用 <use> 引用——整册字帖上万个 path 的 d 串会把打印预览拖垮 */}
                <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
                  <defs>{paths.map((d, j) => <path key={j} id={`s-${row}-${j}`} d={d} />)}</defs>
                </svg>
                {paths.map((_, i) => (
                  <svg viewBox="0 0 1024 1024" key={i}>
                    <g transform="translate(0, 900) scale(1, -1)">
                      {paths.slice(0, i + 1).map((_, j) => (
                        <use key={j} href={`#s-${row}-${j}`} fill={j === i ? '#c0392b' : '#b8b8b8'} />
                      ))}
                    </g>
                  </svg>
                ))}
              </div>
            </div>
          );
        })}
        <p className="sheet-foot">可可的语文学习之路 · 先描红，再自己写</p>
      </div>
    </dialog>
  );
}
