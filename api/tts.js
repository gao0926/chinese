/**
 * 文本转语音：微软 Edge 神经语音（zh-CN-XiaoxiaoNeural，自然真人音色）。
 * GET /api/tts?t=你好 → audio/mpeg
 * 响应带长缓存头，同一文本由 Vercel 边缘缓存，不重复合成。
 */
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

export default async function handler(req, res) {
  const text = String(req.query.t || '').trim().slice(0, 50);
  if (!text) {
    res.status(400).json({ error: 'missing t' });
    return;
  }
  try {
    const tts = new MsEdgeTTS();
    await tts.setMetadata('zh-CN-XiaoxiaoNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, { rate: '-10%' });
    const chunks = [];
    for await (const chunk of audioStream) chunks.push(chunk);
    const buf = Buffer.concat(chunks);
    if (buf.length === 0) throw new Error('empty audio');
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    res.status(200).send(buf);
  } catch (err) {
    res.status(502).json({ error: 'tts failed', detail: String(err && err.message) });
  }
}
