import { useEffect, useRef, useState } from 'react';
import { isHanzi, isPinyinQuery, pinyinLookup } from '../lib/dict';
import volumes from '../data/gradeLists.json';
import { VIEWS } from '../views';

const MAX_PER_TONE = 24;

// 回车直接选字时按「课本里学得越早越常用」排序（输 hao 应得到一下就学的「好」，
// 而不是声调组排前面的「蒿」或二上才学的「号」）
let curriculum;
const curriculumRank = (c) => {
  if (!curriculum) {
    curriculum = new Map();
    volumes.flatMap((v) => [...v.write, ...v.read]).forEach((ch, i) => {
      if (!curriculum.has(ch)) curriculum.set(ch, i);
    });
  }
  return curriculum.get(c) ?? Infinity;
};

export default function Header({ char, onSearch, view, onView }) {
  const [value, setValue] = useState(char);
  const [ghost, setGhost] = useState('');
  const composing = useRef(false);

  useEffect(() => { setValue(char); setGhost(''); }, [char]);

  // 输入拉丁字母时按拼音查字（lv / lü / shuang1 都认）
  const candidates = isPinyinQuery(value) ? pinyinLookup(value) : [];

  const submit = (v) => {
    const s = String(v ?? value).trim();
    const c = s.charAt(0);
    if (isHanzi(c)) onSearch(c);
    else if (candidates.length) {
      // 回车选最常用的候选：课本里最早学的字；都不在课本里就取第一组第一个
      const pool = candidates.flatMap((g) => g.chars.slice(0, 8));
      onSearch(pool.reduce((best, x) => (curriculumRank(x) < curriculumRank(best) ? x : best), pool[0]));
    }
    // 拼音打错了（无候选）：面板上已有「没有读 xx 的常用字」提示，回车不做别的
    else if (c && !isPinyinQuery(s)) onSearch(c);
  };

  /* 聚焦时旧字「隐现」为占位提示，可直接输入新字；没输入就离开则恢复 */
  const handleFocus = () => {
    if (value) {
      setGhost(value);
      setValue('');
    }
  };
  const handleBlur = () => {
    if (!value && ghost) {
      setValue(ghost);
      setGhost('');
    }
  };
  const handleChange = (e) => {
    const v = e.target.value;
    setValue(v);
    if (!composing.current && isHanzi(v.trim().charAt(0))) submit(v);
  };

  return (
    <header>
      <div className="logo">
        <div className="logo-mark kuaile">可</div>
        <h1 className="kuaile">
          可可的<span>语文学习</span>之路
          <small>跟我一笔一画学汉字</small>
        </h1>
      </div>
      <div className="search">
        <input
          value={value}
          maxLength={8}
          placeholder={ghost || '写哪个字？或输拼音'}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onChange={handleChange}
          onCompositionStart={() => { composing.current = true; }}
          onCompositionEnd={(e) => {
            composing.current = false;
            const v = e.target.value;
            if (isHanzi(v.trim().charAt(0))) submit(v);
          }}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        <button onClick={() => submit()}>查一查</button>
        {isPinyinQuery(value) && (
          <div className="py-panel" onMouseDown={(e) => e.preventDefault() /* 别让输入框失焦 */}>
            {candidates.length === 0
              ? <span className="empty-note">没有读「{value}」的常用字，再检查一下拼音～</span>
              : candidates.map(({ py, chars }) => (
                <div className="word-group" key={py}>
                  <span className="py-badge">{py}</span>
                  <div className="chips">
                    {chars.slice(0, MAX_PER_TONE).map((c) => (
                      <span key={c} className="chip radical-char" onClick={() => onSearch(c)}>{c}</span>
                    ))}
                    {chars.length > MAX_PER_TONE && <span className="empty-note">… 共 {chars.length} 字</span>}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
      <nav className="desk-tabs">
        {VIEWS.map(([k, ico, label]) => (
          <button key={k} className={'desk-tab' + (view === k ? ' on' : '')} onClick={() => onView(k)}>
            {ico} {label}
          </button>
        ))}
      </nav>
    </header>
  );
}
