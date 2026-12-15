import { useState } from 'react';
import { FOCUS, GOALS, preferences } from '../lib/review';

function Choices({ title, options, selected, choose }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="tabs">
        {options.map(([key, label]) => (
          <button key={key} className={'tab' + (selected === key ? ' active' : '')}
            aria-pressed={key === selected} onClick={() => choose(key)}>{label}</button>
        ))}
      </div>
    </fieldset>
  );
}

export default function Preferences({ book, update, draft }) {
  const [open, setOpen] = useState(false);
  const { goal, focus } = preferences(book);
  const save = (change) => update((data) => ({
    ...data, preferences: { ...preferences(data), ...change },
  }));
  return (
    <div className="preferences">
      <button className="tab" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? '收起设置 ↑' : '调整计划 · ' + FOCUS[focus]}
      </button>
      {open && <div className="setting-panel">
        <Choices title="每天想写多少字？" options={GOALS.map((n) => [n, n + ' 字'])}
          selected={goal} choose={(n) => save({ goal: n })} />
        <Choices title="练习重点" options={Object.entries(FOCUS)} selected={focus}
          choose={(mode) => save({ focus: mode })} />
        <p>{focus === 'auto' ? '自动搭配参考近 7 天的听写和最近一次难度反馈。' : '手动选择优先于难度反馈。'}
          {draft ? '这组保留原进度，下一组用新设置。' : '新字只从所选课本范围里挑。'}</p>
        <button className="text-action" onClick={() => update((data) => ({
          ...data, preferences: null, feedback: null,
        }))}>恢复默认并清除难度反馈</button>
      </div>}
    </div>
  );
}
