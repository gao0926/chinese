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

/* 云端音频 blob 缓存：同一文本只下载一次，播放零延迟 */
let cloudFailures = 0;
const cloudBroken = () => cloudFailures >= 3;
const audioCache = new Map(); // text -> Promise<objectURL>

function fetchAudioURL(text) {
  if (cloudBroken()) return Promise.reject(new Error('cloud tts disabled'));
  if (!audioCache.has(text)) {
    const p = fetch(`/api/tts?t=${encodeURIComponent(text)}`)
      .then((r) => {
        if (!r.ok) throw new Error(`tts http ${r.status}`);
        return r.blob();
      })
      .then((b) => {
        cloudFailures = 0;
        return URL.createObjectURL(b);
      });
    p.catch(() => {
      cloudFailures++;
      audioCache.delete(text);
    });
    audioCache.set(text, p);
  }
  return audioCache.get(text);
}

/* 预取一批语音（如当前字的全部笔画名），不播放 */
export function prefetchSpeech(texts) {
  for (const t of texts) fetchAudioURL(t).catch(() => {});
}

let speakSeq = 0;
export function speak(text) {
  if (!text) return;
  const token = ++speakSeq;
  try {
    if (hasTTS && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
    clearTimeout(speakTimer);
  } catch { /* 忽略 */ }
  fetchAudioURL(text)
    .then((url) => {
      if (token !== speakSeq) return; // 已有更新的一句
      const a = ensureAudio();
      a.pause();
      a.src = url;
      a.currentTime = 0;
      a.play().catch(() => { if (token === speakSeq) speakLocal(text); });
    })
    .catch(() => {
      if (token === speakSeq) speakLocal(text);
    });
}
