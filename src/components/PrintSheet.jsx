import { useEffect, useMemo, useState } from 'react';
import { loadCharData } from '../lib/charData';
import generated from '../data/generated.json';

const TRACE = 2; // 描红格数
const BLANK = 5; // 空格数

/* 一课的田字格字帖：屏幕上是预览，打印时只剩纸面内容（见 styles.css 的 @media print） */
export default function PrintSheet({ title, chars, onClose }) {
  const [strokes, setStrokes] = useState(null); // 字 -> 笔画路径列表（null 值 = 无数据）

  // 整册字帖有几百行，全部取齐后一次性渲染，避免每个字到达都重建整页 SVG
  useEffect(() => {
    document.body.classList.add('printing');
    let alive = true;
    Promise.allSettled(chars.map((ch) => loadCharData(ch))).then((rs) => {
      if (!alive) return;
      setStrokes(Object.fromEntries(chars.map((ch, i) => [ch, rs[i].status === 'fulfilled' ? rs[i].value.strokes : null])));
    });
    return () => { alive = false; document.body.classList.remove('printing'); };
  }, [chars]);

  const pinyinOf = useMemo(() => Object.fromEntries(chars.map((ch) => [ch, generated.readings[ch]?.[0] || ''])), [chars]);
  const loaded = strokes != null;

  return (
    <div className="print-sheet">
      <div className="print-bar">
        <span className="kuaile">🖨 {title} · {chars.length} 字</span>
        <div className="controls">
          <button className="btn red" onClick={() => window.print()} disabled={!loaded}>
            {loaded ? '打印 / 存为 PDF' : '笔顺加载中…'}
          </button>
          <button className="btn" onClick={onClose}>✕ 关闭</button>
        </div>
      </div>
      <div className="sheet">
        <h2 className="sheet-title">{title} · 写字表　姓名：＿＿＿＿　日期：＿＿＿＿</h2>
        {chars.map((ch) => {
          const py = pinyinOf[ch];
          const paths = strokes?.[ch] || [];
          return (
            <div className="sheet-row" key={ch}>
              <div className="sheet-cells">
                <div className="tz model"><span className="py">{py}</span>{ch}</div>
                {Array.from({ length: TRACE }, (_, i) => <div className="tz trace" key={'t' + i}>{ch}</div>)}
                {Array.from({ length: BLANK }, (_, i) => <div className="tz" key={'b' + i} />)}
              </div>
              <div className="sheet-order">
                {paths.map((_, i) => (
                  <svg viewBox="0 0 1024 1024" key={i}>
                    <g transform="translate(0, 900) scale(1, -1)">
                      {paths.slice(0, i + 1).map((d, j) => <path key={j} d={d} fill={j === i ? '#c0392b' : '#b8b8b8'} />)}
                    </g>
                  </svg>
                ))}
              </div>
            </div>
          );
        })}
        <p className="sheet-foot">可可的语文学习之路 · 先描红，再自己写</p>
      </div>
    </div>
  );
}
