/**
 * Dev-only Vite middleware proxying OpenAI-compatible AI character-card chat completions
 * without CORS restrictions.
 * Mirrors `src-tauri/src/ai.rs` behavior 1:1 (endpoint auto-normalization, optional Bearer
 * key for Ollama, timeout clamping 1500..30000ms, JSON mode with automatic HTTP 400 retry).
 */

const DEFAULT_TIMEOUT_MS = 8_000;
const MIN_TIMEOUT_MS = 1_500;
const MAX_TIMEOUT_MS = 30_000;

export function clampTimeoutMs(raw) {
  const num = Number(raw);
  if (!Number.isFinite(num)) return DEFAULT_TIMEOUT_MS;
  return Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, Math.round(num)));
}

export function normalizeChatEndpoint(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    throw new Error('请先配置 AI 对话接口地址');
  }
  const lower = trimmed.toLowerCase();
  if (!lower.startsWith('http://') && !lower.startsWith('https://')) {
    throw new Error('AI 接口地址必须以 http:// 或 https:// 开头');
  }

  const withoutTrailing = trimmed.replace(/\/+$/, '');
  const lowerTrimmed = withoutTrailing.toLowerCase();
  if (lowerTrimmed.endsWith('/chat/completions')) {
    return withoutTrailing;
  }
  if (lowerTrimmed.endsWith('/v1') || lowerTrimmed.endsWith('/v1beta')) {
    return `${withoutTrailing}/chat/completions`;
  }

  const schemeIdx = withoutTrailing.indexOf('://');
  const afterScheme = schemeIdx >= 0 ? withoutTrailing.slice(schemeIdx + 3) : withoutTrailing;
  if (!afterScheme.includes('/')) {
    return `${withoutTrailing}/v1/chat/completions`;
  }

  return withoutTrailing;
}

function buildCompletionPayload(body, includeJsonFormat) {
  const rawTemp = Number(body.temperature);
  const temperature = Number.isFinite(rawTemp) ? Math.min(2, Math.max(0, rawTemp)) : 0.78;
  const rawMax = Number(body.maxTokens);
  const maxTokens = Number.isFinite(rawMax) ? Math.min(2048, Math.max(32, Math.round(rawMax))) : 220;

  const payload = {
    model: String(body.model || '').trim(),
    messages: (Array.isArray(body.messages) ? body.messages : []).map((m) => ({
      role: String(m.role || 'user'),
      content: String(m.content || ''),
    })),
    temperature,
    max_tokens: maxTokens,
    stream: false,
  };

  if (includeJsonFormat) {
    payload.response_format = { type: 'json_object' };
  }

  return payload;
}

export function extractCompletionContent(parsed) {
  const model = typeof parsed?.model === 'string' ? parsed.model : undefined;
  const choice = Array.isArray(parsed?.choices) ? parsed.choices[0] : null;
  if (!choice) {
    throw new Error('AI 响应中缺少 choices 字段');
  }

  const msgContent = choice?.message?.content;
  let extracted = '';
  if (typeof msgContent === 'string') {
    extracted = msgContent;
  } else if (Array.isArray(msgContent)) {
    extracted = msgContent
      .map((part) => (typeof part === 'string' ? part : typeof part?.text === 'string' ? part.text : ''))
      .join('');
  } else if (typeof choice?.text === 'string') {
    extracted = choice.text;
  }

  const trimmed = extracted.trim();
  if (!trimmed) {
    throw new Error('AI 返回了空白内容');
  }
  return { content: trimmed, model };
}

async function postUpstream(url, headers, payload, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await res.text().catch(() => '');
    return { status: res.status, ok: res.ok, text };
  } catch (err) {
    if (err && typeof err === 'object' && err.name === 'AbortError') {
      throw new Error(`AI 请求超时（>${timeoutMs}ms）`);
    }
    throw new Error(`请求 AI 对话接口失败：${err instanceof Error ? err.message : String(err)}`);
  } finally {
    clearTimeout(timer);
  }
}

async function handleChatCompletionDev(body) {
  const url = normalizeChatEndpoint(body.endpoint);
  const model = String(body.model || '').trim();
  if (!model) {
    throw new Error('请先配置 AI 模型名称');
  }
  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    throw new Error('AI 对话消息不能为空');
  }

  const timeoutMs = clampTimeoutMs(body.timeoutMs);
  const wantJsonMode = Boolean(body.jsonMode);
  const headers = { 'Content-Type': 'application/json' };
  const apiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  let result = await postUpstream(
    url,
    headers,
    buildCompletionPayload(body, wantJsonMode),
    timeoutMs,
  );

  // Automatic fallback retry without response_format if provider rejects JSON mode with HTTP 400
  if (wantJsonMode && result.status === 400) {
    result = await postUpstream(
      url,
      headers,
      buildCompletionPayload(body, false),
      timeoutMs,
    );
  }

  if (!result.ok) {
    const preview = result.text.slice(0, 220);
    throw new Error(`AI 接口返回 HTTP ${result.status}：${preview}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(result.text);
  } catch {
    throw new Error('解析 AI 响应 JSON 失败');
  }

  const { content, model: resolvedModel } = extractCompletionContent(parsed);
  return { content, model: resolvedModel || model };
}

const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    let settled = false;
    req.on('data', (c) => {
      if (settled) return;
      totalBytes += c.length;
      if (totalBytes > MAX_JSON_BODY_BYTES) {
        settled = true;
        reject(new Error('Request payload too large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

export function lofiAiDevPlugin() {
  return {
    name: 'lofi-ai-dev-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'POST' || req.url !== '/__ai/chat') return next();
        try {
          const payload = await readJsonBody(req);
          const result = await handleChatCompletionDev(payload);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(result));
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
        }
      });
    },
  };
}
