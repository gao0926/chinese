// 覆盖接收响应头、下载和解析响应体，旧版浏览器也无需 AbortSignal.timeout。
export async function fetchWithin(url, read, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await read(await fetch(url, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}
