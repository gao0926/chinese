import HanziWriter from 'hanzi-writer';

// 3.7.3 没有销毁 API。仅替换单个目标的收笔注册，保留原有跨画布收笔行为。
// 升级 hanzi-writer 时复查 _setupListeners，并检查切题后的 document 监听数。
class PracticeWriter extends HanziWriter {
  _setupListeners() {
    this.events = new AbortController();
    this.target.addPointerEndListener = (end) => {
      for (const event of ['mouseup', 'touchend']) {
        document.addEventListener(event, end, { signal: this.events.signal });
      }
    };
    super._setupListeners();
  }

  dispose() {
    this.events.abort();
    this.cancelQuiz();
  }
}

export function createWriter(target, ch, options) {
  const writer = new PracticeWriter(target, options);
  writer.setCharacter(ch);
  return writer;
}
