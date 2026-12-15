import { useEffect, useMemo, useState } from 'react';
import volumes from '../data/gradeLists.json';
import { lessonTask } from '../lib/practice';

const STORAGE_KEY = 'browse-pick';
const GRADES = [...new Map(volumes.map((v) => [v.grade, v.name.replace(/[上下]册$/, '')]))];
const TABLES = [['read', '识字表 · 会认'], ['write', '写字表 · 会写']];
const findVol = (grade, term) => volumes.find((v) => v.grade === grade && v.term === term);

function firstPick(vol, table) {
  const key = vol[table]?.length ? table : 'write';
  return { grade: vol.grade, term: vol.term, table: key, lesson: vol.lessons.find((l) => l[key].length)?.label };
}

function loadPick() {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const vol = p && findVol(p.grade, p.term);
    if (vol && TABLES.some(([key]) => key === p.table) && vol[p.table].length &&
        (p.lesson === null || vol.lessons.some((l) => l.label === p.lesson))) return p;
  } catch { /* 无存储时从第一课会写字开始 */ }
  return firstPick(volumes[0], 'write');
}

function Choices({ options, value, choose, group = false }) {
  return (
    <div className={group ? 'seg' : 'tabs'}>
      {options.map(([key, label]) => (
        <button key={key} aria-pressed={value === key}
          className={'tab' + (group ? ' seg-item' : '') + (value === key ? ' active' : '')}
          onClick={() => choose(key)}>{label}</button>
      ))}
    </div>
  );
}

export default function Browse({ current, onSelect, onDictate, onPrint, onScope }) {
  const [pick, setPick] = useState(loadPick);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(pick)); } catch { /* 仍可在本页切换 */ }
  }, [pick]);

  const vol = findVol(pick.grade, pick.term);
  const { table } = pick;
  const index = vol.lessons.findIndex((l) => l.label === pick.lesson);
  const lesson = vol.lessons[index];
  const chars = (lesson || vol)[table];
  const task = useMemo(() => lessonTask(vol, lesson), [vol, lesson]);
  useEffect(() => { onScope(task); }, [onScope, task]);
  const chooseVolume = (grade, term) => {
    const next = findVol(grade, term);
    if (next !== vol) setPick(firstPick(next, table));
  };
  const chooseLesson = (label) => setPick({ ...pick, lesson: label });

  return (
    <section className="browse">
      <div className="browse-head">
        <h2>课本生字<em>·</em>点一个学一个</h2>
        <Choices options={GRADES} value={pick.grade} choose={(g) => chooseVolume(g, pick.term)} />
      </div>
      <div className="browse-sub">
        <Choices group options={volumes.filter((v) => v.grade === pick.grade).map((v) => [v.term, v.term + '册'])}
          value={pick.term} choose={(t) => chooseVolume(pick.grade, t)} />
        <Choices group options={TABLES.filter(([k]) => vol[k].length).map(([k, label]) => [k, label + ' ' + vol[k].length + ' 字'])}
          value={table} choose={(key) => setPick({ ...pick, table: key })} />
        <span className="edition">{vol.edition}教材</span>
      </div>
      <div className="lesson-actions card">
        <div>
          <h3 className="lesson-title kuaile">{task.title}</h3>
          <small>会认 {(lesson || vol).read.length} 字 · 会写 {task.items.length} 字</small>
        </div>
        {task.items.length > 0 ? <>
          <button className="btn sky" onClick={() => onDictate(task)}>🎧 听写{lesson ? '这一课' : '整册'}（{task.items.length} 字）</button>
          <button className="btn" onClick={() => onPrint(task)}>🖨 打印字帖（{task.items.length} 字）</button>
        </> : <span>本课只需认读，没有听写和字帖任务。</span>}
      </div>
      <div className="lessons">
        {lesson && <button className="lesson" disabled={index === 0} onClick={() => chooseLesson(vol.lessons[index - 1].label)}>上一课</button>}
        {vol.lessons.map((l) => (
          <button key={l.label} aria-pressed={lesson === l}
            className={'lesson' + (lesson === l ? ' active' : '') + (!l[table].length ? ' empty' : '')}
            onClick={() => chooseLesson(l.label)}>{l.label}</button>
        ))}
        {lesson && <button className="lesson" disabled={index + 1 === vol.lessons.length} onClick={() => chooseLesson(vol.lessons[index + 1].label)}>下一课</button>}
        <button className={'lesson' + (!lesson ? ' active' : '')} aria-pressed={!lesson} onClick={() => chooseLesson(null)}>全册</button>
      </div>
      {!chars.length && <p className="card" role="status">本课没有{table === 'write' ? '会写' : '会认'}字。
        <button className="chip" onClick={() => setPick({ ...pick, table: table === 'write' ? 'read' : 'write' })}>
          看本课{table === 'write' ? '识字表' : '写字表'}
        </button>
      </p>}
      <div className="char-grid">
        {chars.map((ch) => (
          <button key={ch} className={'char-cell' + (ch === current ? ' current' : '')}
            onClick={() => onSelect(ch, vol.key)}>{ch}</button>
        ))}
      </div>
    </section>
  );
}
