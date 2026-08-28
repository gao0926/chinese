import { useEffect, useState } from 'react';
import volumes from '../data/gradeLists.json';

const GRADES = ['一', '二', '三', '四', '五', '六'];
const STORAGE_KEY = 'browse-pick';

const findVol = (grade, term) => volumes.find((v) => v.grade === grade && v.term === term);

function loadPick() {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (p && findVol(p.grade, p.term) && ['read', 'write'].includes(p.table)) return p;
  } catch { /* 无存储或解析失败时用默认 */ }
  return { grade: 1, term: '上', table: 'write' };
}

export default function Browse({ current, onSelect }) {
  const [pick, setPick] = useState(loadPick);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pick)); } catch { /* 忽略 */ }
  }, [pick]);

  const vol = findVol(pick.grade, pick.term);
  // 六年级只有写字表
  const table = vol.read.length ? pick.table : 'write';
  const chars = vol[table];

  return (
    <section className="browse">
      <div className="browse-head">
        <h2>课本生字<em>·</em>点一个学一个</h2>
        <div className="tabs">
          {GRADES.map((g, i) => (
            <span
              key={g}
              className={'tab' + (pick.grade === i + 1 ? ' active' : '')}
              onClick={() => setPick({ ...pick, grade: i + 1 })}
            >{g}年级</span>
          ))}
        </div>
      </div>
      <div className="browse-sub">
        <div className="seg">
          {['上', '下'].map((t) => (
            <span
              key={t}
              className={'seg-item' + (pick.term === t ? ' active' : '')}
              onClick={() => setPick({ ...pick, term: t })}
            >{t}册</span>
          ))}
        </div>
        <div className="seg">
          {vol.read.length > 0 && (
            <span
              className={'seg-item' + (table === 'read' ? ' active' : '')}
              onClick={() => setPick({ ...pick, table: 'read' })}
            >识字表 · 会认 {vol.read.length} 字</span>
          )}
          <span
            className={'seg-item' + (table === 'write' ? ' active' : '')}
            onClick={() => setPick({ ...pick, table: 'write' })}
          >写字表 · 会写 {vol.write.length} 字</span>
        </div>
        <span className={'edition' + (vol.edition === '旧版' ? ' old' : '')}>
          {vol.edition === '旧版' ? '旧版教材（新版 2027 年春发行）' : '2024 新版教材'}
        </span>
      </div>
      <div className="char-grid">
        {chars.map((ch) => (
          <div
            key={ch}
            className={'char-cell' + (ch === current ? ' current' : '')}
            onClick={() => onSelect(ch)}
          >{ch}</div>
        ))}
      </div>
    </section>
  );
}
