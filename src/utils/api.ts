export async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (!trimmed || trimmed.startsWith('<')) {
    throw new Error('AI 服务响应超时或通道繁忙，请点击重试');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('AI 响应格式异常，请点击重试');
  }

  if (!res.ok) {
    let rawErr = parsed?.error || 'AI 评测服务暂时繁忙，请稍后重试';
    if (typeof rawErr === 'object') {
      rawErr = rawErr?.message || JSON.stringify(rawErr);
    }
    if (
      typeof rawErr === 'string' &&
      (rawErr.includes('503') ||
        rawErr.includes('high demand') ||
        rawErr.includes('UNAVAILABLE') ||
        rawErr.includes('overloaded') ||
        rawErr.includes('timed out'))
    ) {
      throw new Error('AI 节点当前访问量较大，请点击重试');
    }
    throw new Error(String(rawErr));
  }

  return parsed as T;
}
