const maximumBodyBytes = 256 * 1024;
const accessBlockedStatuses = new Set([401, 403, 429]);
const accessBlockedPattern = /验证码|登录后继续|captcha/i;

async function readBodyPrefix(response) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let text = '';
  try {
    while (bytesRead < maximumBodyBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = maximumBodyBytes - bytesRead;
      const chunk =
        value.byteLength > remaining ? value.subarray(0, remaining) : value;
      bytesRead += chunk.byteLength;
      text += decoder.decode(chunk, { stream: true });
      if (value.byteLength > remaining) break;
    }
    text += decoder.decode();
    return text;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function checkKnowledgeUrl(url, timeoutMs = 30_000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: controller.signal,
    });
    if (accessBlockedStatuses.has(response.status)) {
      return { url, status: 'access-blocked', httpStatus: response.status };
    }
    const bodyPrefix = await readBodyPrefix(response);
    if (accessBlockedPattern.test(bodyPrefix)) {
      return { url, status: 'access-blocked', httpStatus: response.status };
    }
    return {
      url,
      status: response.ok ? 'available' : 'unavailable',
      httpStatus: response.status,
    };
  } catch {
    return { url, status: 'unknown' };
  } finally {
    clearTimeout(timeout);
  }
}
