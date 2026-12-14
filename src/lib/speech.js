import { fetchWithin } from './fetch.js';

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

// 每次朗读的下载、播放和本地回退共享一个取消信号。
let current = null;
export function stopSpeech() {
  current?.abort();
  current = null;
  audioEl?.pause();
  try {
    if (hasTTS) speechSynthesis.cancel();
  } catch { /* 平台拒绝取消语音时仍可用云端播放 */ }
}

function speakLocal(text, signal) {
  return new Promise((resolve) => {
    if (!hasTTS || signal.aborted) { resolve(false); return; }
    const cancel = () => finish(false);
    const finish = (ok) => {
      clearTimeout(start);
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      resolve(ok);
    };
    const start = setTimeout(() => {
      try {
        if (speechSynthesis.paused) speechSynthesis.resume();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = 'zh-CN';
        if (zhVoice) u.voice = zhVoice;
        u.rate = 0.75;
        u.onend = () => finish(true);
        u.onerror = cancel;
        speechSynthesis.speak(u);
      } catch { cancel(); }
    }, 60);
    const timeout = setTimeout(() => { cancel(); speechSynthesis.cancel(); }, MAX_WAIT);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

let cloudFailures = 0;
let retryAfter = 0;
const audioCache = new Map();
const endCache = new Map();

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

// 预取和播放复用同一下载。切题仅取消播放者，下载自身受 4 秒上限约束。
function fetchAudioBlob(text) {
  if (audioCache.has(text)) return audioCache.get(text);
  if (Date.now() < retryAfter) return Promise.reject(new Error('tts cooldown'));
  const task = fetchWithin(`/api/tts?t=${encodeURIComponent(text)}`, async (r) => {
    if (!r.ok || !r.headers.get('content-type')?.startsWith('audio/')) throw new Error('tts unavailable');
    const blob = await r.blob();
    if (!blob.size) throw new Error('empty audio');
    cloudFailures = 0;
    retryAfter = 0;
    return blob;
  }, 4000).catch((error) => {
    audioCache.delete(text);
    if (++cloudFailures >= 3) retryAfter = Date.now() + 30000;
    throw error;
  });
  audioCache.set(text, task);
  if (audioCache.size > 96) {
    const oldest = audioCache.keys().next().value;
    audioCache.delete(oldest);
    endCache.delete(oldest);
  }
  return task;
}

export function prefetchSpeech(texts) {
  for (const t of texts) fetchAudioBlob(t).catch(() => {});
}

function playCloud(text, blob, signal) {
  const a = ensureAudio();
  const url = URL.createObjectURL(blob);
  a.src = url;
  let end = Infinity;
  voicedEnd(text, blob).then((v) => { end = v; });
  return new Promise((resolve) => {
    const finish = (ok) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', fail);
      a.onended = a.onerror = a.ontimeupdate = null;
      a.pause();
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      finish(ok);
    };
    const fail = () => done(false);
    const timer = setTimeout(fail, MAX_WAIT);
    signal.addEventListener('abort', fail, { once: true });
    a.onended = () => done(true);
    a.onerror = fail;
    a.ontimeupdate = () => { if (a.currentTime >= end) done(true); };
    a.play().catch(fail);
  });
}

// true 表示已读完，false 表示两种播放方式均失败，取消时返回 null。
export async function speak(text) {
  if (!text) return false;
  stopSpeech();
  current = new AbortController();
  const { signal } = current;
  try {
    const blob = await fetchAudioBlob(text);
    if (signal.aborted) return null;
    if (await playCloud(text, blob, signal)) return true;
    if (!signal.aborted) audioCache.delete(text);
  } catch { /* 静态预览、离线或不支持音频时改用本地语音 */ }
  if (signal.aborted) return null;
  const ok = await speakLocal(text, signal);
  return signal.aborted ? null : ok;
}
