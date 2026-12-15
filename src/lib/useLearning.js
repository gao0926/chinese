import { useCallback, useEffect, useRef, useState } from 'react';
import { decodeBook, emptyBook, STORE } from './learning';

function read() {
  try { return { book: decodeBook(localStorage.getItem(STORE)), temporary: false }; }
  catch { return { book: emptyBook(), temporary: true }; }
}

export function useLearning() {
  const [state, setState] = useState(read);
  const current = useRef(state);
  const publish = useCallback((s) => {
    current.current = s;
    setState(s);
  }, []);

  useEffect(() => {
    const sync = (e) => {
      if (e.key === STORE && !current.current.temporary) publish(read());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [publish]);

  // 按已完成的题保存。写入失败时保留当前页面的进度，不覆盖损坏的旧数据。
  const update = useCallback((transform) => {
    let { book, temporary } = current.current;
    if (!temporary) {
      const latest = read();
      if (latest.temporary) temporary = true;
      else book = latest.book;
    }
    book = transform(book);
    if (!temporary) {
      try { localStorage.setItem(STORE, JSON.stringify(book)); }
      catch { temporary = true; }
    }
    publish({ book, temporary });
  }, [publish]);

  const clear = () => {
    try { localStorage.removeItem(STORE); }
    catch { return false; }
    publish({ book: emptyBook(), temporary: false });
    return true;
  };

  return { ...state, update, clear };
}
