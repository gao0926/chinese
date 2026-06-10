/* 中文朗读：优先用 /api/tts 云端神经语音（自然真人音色），
 * 失败时退回浏览器 Web Speech。
 * iOS 限制：音频与语音合成都必须由首次用户触摸「解锁」。 */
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

/* 共享 audio 元素：解锁一次后即可程序化播放 */
let audioEl = null;
function ensureAudio() {
  if (!audioEl) {
    audioEl = new Audio();
    audioEl.preload = 'auto';
  }
  return audioEl;
}

const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

let unlocked = false;
export function unlockSpeech() {
  if (unlocked) return;
  unlocked = true;
  try {
    const a = ensureAudio();
    a.src = SILENT_WAV;
    a.play().catch(() => {});
  } catch { /* 忽略 */ }
  if (hasTTS) {
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speechSynthesis.speak(u);
    } catch { /* 忽略 */ }
  }
}

let speakTimer = null;
function speakLocal(text) {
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

let cloudBroken = false;
export function speak(text) {
  if (!text) return;
  if (cloudBroken) { speakLocal(text); return; }
  try {
    if (hasTTS && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
    clearTimeout(speakTimer);
    const a = ensureAudio();
    a.pause();
    a.onerror = () => { cloudBroken = true; speakLocal(text); };
    a.src = `/api/tts?t=${encodeURIComponent(text)}`;
    a.play().catch(() => speakLocal(text));
  } catch {
    speakLocal(text);
  }
}
