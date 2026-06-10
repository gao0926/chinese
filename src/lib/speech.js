export function speak(text) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-CN';
    u.rate = 0.75;
    speechSynthesis.speak(u);
  } catch { /* TTS 不可用时静默跳过 */ }
}
