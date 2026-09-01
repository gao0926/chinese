import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header';
import WriterCard from './components/WriterCard';
import InfoCard from './components/InfoCard';
import Browse from './components/Browse';
import RadicalPark from './components/RadicalPark';
import Dictation from './components/Dictation';
import PrintSheet from './components/PrintSheet';
import { analyze, isHanzi, loadWords, withWords } from './lib/dict';
import { unlockSpeech } from './lib/speech';

export default function App() {
  const [char, setChar] = useState('好');
  const [toast, setToast] = useState('');
  const [dictation, setDictation] = useState(null); // { title, chars }
  const [printing, setPrinting] = useState(null); // { title, chars }
  const toastTimer = useRef(null);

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

  const loadChar = useCallback((ch) => {
    if (!isHanzi(ch)) {
      showToast('请输入一个汉字哦～');
      return;
    }
    setChar(ch);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [showToast]);

  const base = useMemo(() => analyze(char), [char]);
  const [words, setWords] = useState({});
  useEffect(() => {
    let alive = true;
    setWords({});
    loadWords(char).then((w) => alive && setWords(w));
    return () => { alive = false; };
  }, [char]);
  const info = useMemo(() => withWords(base, words), [base, words]);

  return (
    <>
      <Header char={char} onSearch={loadChar} />
      <main>
        <section className="detail">
          <WriterCard char={char} firstWord={info.firstWord} onNotFound={showToast} />
          <InfoCard info={info} onSelect={loadChar} />
        </section>
        <Browse
          current={char}
          onSelect={loadChar}
          onDictate={(title, chars) => setDictation({ title, chars })}
          onPrint={(title, chars) => setPrinting({ title, chars })}
        />
        <RadicalPark onSelect={loadChar} />
      </main>
      {printing && <PrintSheet title={printing.title} chars={printing.chars} onClose={() => setPrinting(null)} />}
      {dictation && (
        <Dictation
          title={dictation.title}
          chars={dictation.chars}
          onClose={() => setDictation(null)}
          onPick={(ch) => { setDictation(null); loadChar(ch); }}
        />
      )}
      <footer>
        可可的语文学习之路 · 笔画数据 <a href="https://hanziwriter.org" target="_blank" rel="noreferrer">hanzi-writer</a>
        　字典数据 <a href="https://theajack.github.io/cnchar/" target="_blank" rel="noreferrer">cnchar</a>
        　词语读音 <a href="https://www.mdbg.net/chinese/dictionary?page=cc-cedict" target="_blank" rel="noreferrer">CC-CEDICT</a>（CC BY-SA 4.0）
      </footer>
      <div id="toast" className={toast ? 'show' : ''}>{toast}</div>
    </>
  );
}
