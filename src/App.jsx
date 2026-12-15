import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Notebook from './components/Notebook';
import { useLearning } from './lib/useLearning';
import { dayKey, recordTrace, recordAnswer } from './lib/learning';
import Header from './components/Header';
import WriterCard from './components/WriterCard';
import InfoCard from './components/InfoCard';
import Browse from './components/Browse';
import RadicalPark from './components/RadicalPark';
import Dictation from './components/Dictation';
import PrintSheet from './components/PrintSheet';
import { analyze, isHanzi, loadWords, withWords } from './lib/dict';
import { stopSpeech, unlockSpeech } from './lib/speech';
import { VIEWS } from './views';

const VIEW_KEY = 'view-pick';

function loadView() {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    if (VIEWS.some(([k]) => k === v)) return v;
  } catch { /* 用默认 */ }
  return 'cha';
}

export default function App() {
  const [char, setChar] = useState('好');
  const [volume, setVolume] = useState(null);
  const [view, _setView] = useState(loadView);
  const [toast, setToast] = useState('');
  const [dictation, setDictation] = useState(null);
  const [scope, setScope] = useState(null);
  const [summary, setSummary] = useState(null);
  const { book, update, clear, temporary } = useLearning();
  const record = useCallback((task, results) => {
    update((previous) => recordAnswer(previous, task, results));
  }, [update]);
  const [printing, setPrinting] = useState(null);
  const start = (task) => {
    stopSpeech();
    const id = task.results?.length ? task.id : (globalThis.crypto?.randomUUID?.() ?? Date.now().toString());
    setDictation({ ...task, id });
  };
  const toastTimer = useRef(null);

  const setView = useCallback((v) => {
    stopSpeech();
    setToast('');
    _setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* 忽略 */ }
    window.scrollTo({ top: 0 });
  }, []);

  // iOS：首次触摸时解锁语音合成
  useEffect(() => {
    const unlock = () => unlockSpeech();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('touchend', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchend', unlock);
    };
  }, []);

  const showToast = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2200);
  }, []);

  /* 从任何视图点字都切到「查字」开始练；课本/偏旁视图保持挂载，切回时状态还在 */
  const loadChar = useCallback((ch, book = null) => {
    if (!isHanzi(ch)) {
      showToast('请输入一个汉字哦～');
      return;
    }
    setVolume(book);
    setChar(ch);
    setView('cha');
  }, [showToast, setView]);

  const base = useMemo(() => analyze(char, volume), [char, volume]);
  const [words, setWords] = useState({ ch: char, map: {} });
  useEffect(() => {
    let alive = true;
    if (view !== 'cha') return;
    loadWords(char).then((map) => alive && setWords({ ch: char, map }));
    return () => { alive = false; };
  }, [char, view]);
  // 组词是异步到的，只有属于当前字的那份才能用（否则换字后的第一帧会拿上一个字的词）
  const info = useMemo(() => withWords(base, words.ch === char ? words.map : {}), [base, words, char]);

  return (
    <>
      <Header char={char} onSearch={loadChar} view={view} onView={setView} />
      <main>
        {temporary && <p className="load-error" role="alert">本机存储不可用或记录异常，学习进度仅在本页有效。</p>}
        {summary && <button className="btn summary-back" onClick={() => {
          start(summary);
          setSummary(null);
        }}>← 返回听写小结</button>}
        <section className={'detail' + (view === 'cha' ? '' : ' view-off')}>
          <WriterCard
            char={char}
            reading={info.pinyins[0]}
            example={info.firstWord}
            active={view === 'cha' && !dictation}
            onNotFound={showToast}
            onTraceDone={() => update((previous) => recordTrace(previous))}
            onDictate={() => start({ title: '单字听写', items: [{ ch: char, volume }], single: true })}
          />
          <InfoCard info={info} onSelect={loadChar} onNotice={showToast} />
        </section>
        <div className={view === 'ke' ? '' : 'view-off'}>
          <Browse
            current={char}
            onScope={setScope}
            onSelect={loadChar}
            onDictate={start}
            onPrint={setPrinting}
          />
        </div>
        <div className={view === 'pian' ? '' : 'view-off'}>
          <RadicalPark active={view === 'pian'} onSelect={loadChar} />
        </div>
        {view === 'book' && scope && <Notebook book={book} scope={scope} update={update} onStart={start} onPrint={setPrinting}
          onBrowse={() => setView('ke')} onSelect={loadChar} temporary={temporary}
          onClear={() => {
            if (!clear()) { showToast('无法清空，请检查浏览器存储权限'); return; }
            setSummary(null);
            showToast('本机学习记录已清空');
          }} />}
      </main>
      {printing && <PrintSheet {...printing} onClose={() => setPrinting(null)} />}
      {dictation && (
        <Dictation
          key={dictation.id}
          task={dictation}
          onRecord={record}
          temporary={temporary}
          feedback={book.feedback}
          onFeedback={(value) => update((previous) => ({
            ...previous, feedback: { task: dictation.id, value, day: dayKey() },
          }))}
          onStart={start}
          onPrint={setPrinting}
          onClose={() => setDictation(null)}
          onPick={({ ch, volume }, results) => {
            setSummary({ ...dictation, results });
            setDictation(null);
            loadChar(ch, volume);
          }}
        />
      )}
      <footer>
        可可的语文学习之路 · 笔画数据 <a href="https://hanziwriter.org" target="_blank" rel="noreferrer">hanzi-writer</a>
        　字典数据 <a href="https://theajack.github.io/cnchar/" target="_blank" rel="noreferrer">cnchar</a>
        　词语读音 <a href="https://www.mdbg.net/chinese/dictionary?page=cc-cedict" target="_blank" rel="noreferrer">CC-CEDICT</a>（CC BY-SA 4.0）
      </footer>
      <nav className="tabbar-bottom">
        {VIEWS.map(([k, ico, label]) => (
          <button key={k} aria-current={view === k ? 'page' : undefined} className={'tab-btn' + (view === k ? ' on' : '')} onClick={() => setView(k)}>
            <span className="ico">{ico}</span>
            <span className="txt">{label}</span>
          </button>
        ))}
      </nav>
      <div role="status" id="toast" className={toast ? 'show' : ''}>{toast}</div>
    </>
  );
}
