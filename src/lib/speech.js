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

const MAX_WAIT = 8000; // 播放事件不来时的保底，避免等待方卡死

let speakTimer = null;
/* 浏览器自带语音；返回读完（或无法读）时 resolve 的 Promise */
function speakLocal(text) {
  return new Promise((resolve) => {
    if (!hasTTS) { resolve(); return; }
    try {
      if (speechSynthesis.paused) speechSynthesis.resume();
      if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
      clearTimeout(speakTimer);
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      if (zhVoice) u.voice = zhVoice;
      u.rate = 0.75;
      u.onend = u.onerror = () => resolve();
      speakTimer = setTimeout(() => speechSynthesis.speak(u), 60);
      setTimeout(resolve, MAX_WAIT);
    } catch { resolve(); }
  });
}

/* 云端音频 blob 缓存：同一文本只下载一次，播放零延迟 */
let cloudFailures = 0;
const cloudBroken = () => cloudFailures >= 3;
const audioCache = new Map(); // text -> Promise<{ url: objectURL, blob }>
const endCache = new Map(); // text -> Promise<实际发声结束秒数>

/* 云端合成的片段尾部有 0.7～1.3 秒静音；解码找到最后一个有声采样，播放到那里就算读完。
 * 解码只在这段第一次真正播放时做（预取一批时不解码），结果缓存 */
let audioCtx = null;
const SILENCE = 0.02; // 归一化幅度阈值
function voicedEnd(text, blob) {
  if (!endCache.has(text)) {
    endCache.set(text, (async () => {
      try {
        audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
        const decoded = await audioCtx.decodeAudioData(await blob.arrayBuffer());
        const pcm = decoded.getChannelData(0);
        let i = pcm.length - 1;
        while (i > 0 && Math.abs(pcm[i]) < SILENCE) i--;
        return i / decoded.sampleRate + 0.15;
      } catch {
        return Infinity; // 解不了就等 ended
      }
    })());
  }
  return endCache.get(text);
}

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
        return { url: URL.createObjectURL(b), blob: b };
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
let interruptPending = null; // 正在播放那一句的「结束」回调，新的一句开始时调用它
/* 朗读一句；返回的 Promise 在读完时 resolve（被更新的一句打断、出错、超时也会 resolve），
 * 逐笔播放靠它把动画节奏对齐到语音 */
export function speak(text) {
  if (!text) return Promise.resolve();
  const token = ++speakSeq;
  interruptPending?.();
  try {
    if (hasTTS && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
    clearTimeout(speakTimer);
  } catch { /* 忽略 */ }
  return fetchAudioURL(text)
    .then(({ url, blob }) => {
      if (token !== speakSeq) return undefined; // 已有更新的一句
      const a = ensureAudio();
      a.pause();
      a.src = url; // 注意：改 src 会派发 emptied，不能拿它当结束信号
      a.currentTime = 0;
      let end = Infinity; // 解码好之前先按 ended 算
      voicedEnd(text, blob).then((v) => { end = v; });
      return new Promise((resolve) => {
        const done = () => {
          for (const ev of ['ended', 'error', 'timeupdate']) a.removeEventListener(ev, onEvent);
          if (interruptPending === done) interruptPending = null;
          resolve();
        };
        // 真正的发声结束后就算读完，尾部静音让它自己放完
        const onEvent = (e) => { if (e.type !== 'timeupdate' || a.currentTime >= end) done(); };
        interruptPending = done;
        for (const ev of ['ended', 'error', 'timeupdate']) a.addEventListener(ev, onEvent);
        setTimeout(done, MAX_WAIT);
        a.play().catch(() => (token === speakSeq ? speakLocal(text) : Promise.resolve()).then(done));
      });
    })
    .catch(() => (token === speakSeq ? speakLocal(text) : undefined));
}
