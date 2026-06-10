import { useEffect, useState } from 'react';

export default function Header({ char, onSearch }) {
  const [value, setValue] = useState(char);

  useEffect(() => { setValue(char); }, [char]);

  const submit = () => onSearch(value.trim());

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
          maxLength={1}
          placeholder="写哪个字？"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        <button onClick={submit}>查一查</button>
      </div>
    </header>
  );
}
