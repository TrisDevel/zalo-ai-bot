/**
 * Executes an HTTP Tool API call and extracts/truncates the response
 * so it can be injected as real-time grounding context for the AI Engine.
 */
function pickByPath(obj, dotPath) {
  if (!dotPath || !obj || typeof obj !== 'object') return obj;
  const parts = String(dotPath)
    .split('.')
    .map((p) => p.trim())
    .filter(Boolean);
  let cur = obj;
  for (const part of parts) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[part];
  }
  return cur;
}

export async function executeTool(tool, userMessage = '') {
  const startedAt = Date.now();
  const method = (tool.method || 'GET').toUpperCase();
  const encodedMsg = encodeURIComponent(String(userMessage || ''));
  const url = String(tool.url || '').replace(/\{\{\s*message\s*\}\}/gi, encodedMsg).trim();

  if (!/^https?:\/\//i.test(url)) {
    return {
      ok: false,
      toolId: tool.id,
      toolName: tool.name,
      error: 'URL của Tool phải bắt đầu bằng http:// hoặc https://',
      latencyMs: Date.now() - startedAt,
    };
  }

  let headers = {};
  if (tool.headers && typeof tool.headers === 'object') {
    headers = { ...tool.headers };
  } else if (typeof tool.headers === 'string' && tool.headers.trim()) {
    try {
      headers = JSON.parse(tool.headers);
    } catch {
      // ignore invalid JSON headers
    }
  }

  const fetchOptions = {
    method,
    headers,
    signal: AbortSignal.timeout(10000),
  };

  if (method !== 'GET' && method !== 'HEAD' && tool.bodyTemplate) {
    fetchOptions.body = String(tool.bodyTemplate).replace(
      /\{\{\s*message\s*\}\}/gi,
      String(userMessage || '')
    );
    if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
      fetchOptions.headers['Content-Type'] = 'application/json';
    }
  }

  try {
    const res = await fetch(url, fetchOptions);
    const rawText = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText;
    }

    const extracted =
      tool.responsePath && typeof parsed === 'object' ? pickByPath(parsed, tool.responsePath) : parsed;
    const finalData = extracted !== undefined ? extracted : parsed;
    const serialized =
      typeof finalData === 'string' ? finalData : JSON.stringify(finalData, null, 2);

    if (!res.ok) {
      return {
        ok: false,
        toolId: tool.id,
        toolName: tool.name,
        status: res.status,
        error: `HTTP ${res.status}: ${serialized.slice(0, 400)}`,
        latencyMs: Date.now() - startedAt,
      };
    }

    return {
      ok: true,
      toolId: tool.id,
      toolName: tool.name,
      status: res.status,
      text: serialized.slice(0, 2200),
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      ok: false,
      toolId: tool.id,
      toolName: tool.name,
      error: err.message || 'Lỗi khi gọi API',
      latencyMs: Date.now() - startedAt,
    };
  }
}
