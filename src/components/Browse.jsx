import { useEffect, useState } from 'react';
import volumes from '../data/gradeLists.json';

const STORAGE_KEY = 'browse-pick';

// 年级 / 册次 / 表名都从数据推导，脚本改了收录范围这里自动跟着变
const GRADES = [...new Map(volumes.map((v) => [v.grade, v.name.replace(/[上下]册$/, '')]))];
const TABLES = [['read', '识字表 · 会认'], ['write', '写字表 · 会写']];
const findVol = (grade, term) => volumes.find((v) => v.grade === grade && v.term === term);

function loadPick() {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (p && findVol(p.grade, p.term) && TABLES.some(([k]) => k === p.table)) return p;
  } catch { /* 无存储或解析失败时用默认 */ }
  return { grade: volumes[0].grade, term: volumes[0].term, table: 'write' };
}

export default function Browse({ current, onSelect }) {
  const [pick, setPick] = useState(loadPick);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pick)); } catch { /* 忽略 */ }
  }, [pick]);

  const vol = findVol(pick.grade, pick.term);
  const terms = volumes.filter((v) => v.grade === pick.grade).map((v) => v.term);
  const tables = TABLES.filter(([k]) => vol[k].length > 0); // 六年级只有写字表
  const table = tables.some(([k]) => k === pick.table) ? pick.table : tables[0][0];

  const seg = (items, isActive, onPick) => (
    <div className="seg">
      {items.map(([key, label]) => (
        <span
          key={key}
          className={'tab seg-item' + (isActive(key) ? ' active' : '')}
          onClick={() => onPick(key)}
        >{label}</span>
      ))}
    </div>
  );

  return (
    <section className="browse">
      <div className="browse-head">
        <h2>课本生字<em>·</em>点一个学一个</h2>
        <div className="tabs">
          {GRADES.map(([g, label]) => (
            <span
              key={g}
              className={'tab' + (pick.grade === g ? ' active' : '')}
              onClick={() => setPick({ ...pick, grade: g })}
            >{label}</span>
          ))}
        </div>
      </div>
      <div className="browse-sub">
        {seg(terms.map((t) => [t, `${t}册`]), (t) => pick.term === t, (t) => setPick({ ...pick, term: t }))}
        {seg(tables.map(([k, label]) => [k, `${label} ${vol[k].length} 字`]), (k) => table === k, (k) => setPick({ ...pick, table: k }))}
        <span className={'edition' + (vol.edition === '旧版' ? ' old' : '')}>
          {vol.edition === '旧版' ? '旧版教材（新版 2027 年春发行）' : '2024 新版教材'}
        </span>
      </div>
      <div className="char-grid">
        {vol[table].map((ch) => (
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
