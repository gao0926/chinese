import { useEffect, useRef, useState } from 'react';
import { isHanzi } from '../lib/dict';

export default function Header({ char, onSearch }) {
  const [value, setValue] = useState(char);
  const [ghost, setGhost] = useState('');
  const composing = useRef(false);

  useEffect(() => { setValue(char); setGhost(''); }, [char]);

  const submit = (v) => {
    const c = String(v ?? value).trim().charAt(0);
    if (c) onSearch(c);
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
          maxLength={4}
          placeholder={ghost || '写哪个字？'}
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
      </div>
    </header>
  );
}
