import { useState } from 'react';
import { GRADE_LISTS, PLACEHOLDER_TABS } from '../data/gradeLists';

const TAB_NAMES = Object.keys(GRADE_LISTS);

export default function Browse({ current, onSelect, onToast }) {
  const [active, setActive] = useState(TAB_NAMES[0]);
  const chars = [...GRADE_LISTS[active]];

  return (
    <section className="browse">
      <div className="browse-head">
        <h2>常用字<em>·</em>点一个学一个</h2>
        <div className="tabs">
          {TAB_NAMES.map((name) => (
            <span
              key={name}
              className={'tab' + (name === active ? ' active' : '')}
              onClick={() => setActive(name)}
            >
              {name}（{GRADE_LISTS[name].length}字）
            </span>
          ))}
          {PLACEHOLDER_TABS.map((name) => (
            <span
              key={name}
              className="tab placeholder"
              onClick={() => onToast(`「${name}」字表正在校对收录中，先看看前面几册吧～`)}
            >
              {name}
            </span>
          ))}
        </div>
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
