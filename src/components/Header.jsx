import { useEffect, useRef, useState } from 'react';
import { isHanzi, isPinyinQuery, pinyinLookup } from '../lib/dict';
import { VIEWS } from '../views';

const MAX_PER_TONE = 24;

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
    // 拼音只有一个声调组时回车直接取最常用的字；多个声调让孩子在面板里点
    else if (candidates.length === 1 && candidates[0].chars.length) onSearch(candidates[0].chars[0]);
    else if (c && !candidates.length) onSearch(c);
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
