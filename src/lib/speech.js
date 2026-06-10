/* 中文朗读，含 iOS Safari 兼容处理：
 * - iOS 要求首次发声必须发生在用户手势内 → 首次触摸时用静音空句「解锁」
 * - iOS 上 cancel() 后同步 speak() 会被吞掉 → 延迟 60ms 再播
 * - 显式选择中文音色，避免个别系统默认音色读不了中文 */
const hasTTS = typeof speechSynthesis !== 'undefined';
let zhVoice = null;

function pickVoice() {
  const voices = speechSynthesis.getVoices();
  zhVoice =
    voices.find((v) => /^zh[-_]CN/i.test(v.lang)) ||
    voices.find((v) => /^zh/i.test(v.lang)) ||
    null;
}
if (hasTTS) {
  pickVoice();
  speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
}

let unlocked = false;
export function unlockSpeech() {
  if (!hasTTS || unlocked) return;
  unlocked = true;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    speechSynthesis.speak(u);
  } catch { /* 忽略 */ }
}

let speakTimer = null;
export function speak(text) {
  if (!hasTTS) return;
  try {
    if (speechSynthesis.paused) speechSynthesis.resume();
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    clearTimeout(speakTimer);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    if (zhVoice) u.voice = zhVoice;
    u.rate = 0.75;
    speakTimer = setTimeout(() => speechSynthesis.speak(u), 60);
  } catch { /* TTS 不可用时静默跳过 */ }
}
