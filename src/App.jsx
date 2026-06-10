import { useCallback, useMemo, useRef, useState } from 'react';
import Header from './components/Header';
import WriterCard from './components/WriterCard';
import InfoCard from './components/InfoCard';
import Browse from './components/Browse';
import { analyze, isHanzi } from './lib/dict';

export default function App() {
  const [char, setChar] = useState('好');
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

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

  const info = useMemo(() => analyze(char), [char]);

  return (
    <>
      <Header char={char} onSearch={loadChar} />
      <main>
        <section className="detail">
          <WriterCard char={char} firstWord={info.firstWord} onNotFound={showToast} />
          <InfoCard info={info} onSelect={loadChar} />
        </section>
        <Browse current={char} onSelect={loadChar} onToast={showToast} />
      </main>
      <footer>
        可可的语文学习之路 · 笔画数据 <a href="https://hanziwriter.org" target="_blank" rel="noreferrer">hanzi-writer</a>
        　字典数据 <a href="https://theajack.github.io/cnchar/" target="_blank" rel="noreferrer">cnchar</a>
      </footer>
      <div id="toast" className={toast ? 'show' : ''}>{toast}</div>
    </>
  );
}
