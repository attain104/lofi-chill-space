/**
 * Dev-only Vite middleware proxying OpenAI-compatible and local/custom REST TTS
 * requests without browser CORS restrictions.
 * In Tauri desktop production builds, the same protocol runs natively in Rust
 * (`src-tauri/src/tts.rs`).
 */

function jsonEscapeInner(raw) {
  return JSON.stringify(String(raw ?? '')).slice(1, -1);
}

function renderCustomPostTemplate(tmpl, body, text) {
  const emotion = String(body.emotion || '').trim() || 'neutral';
  const instruct = String(body.instruct || '').trim() || emotion;
  const voice = String(body.voice || '').trim();
  const model = String(body.model || '').trim();
  const refAudio = String(body.refAudio || '').trim();
  const refText = String(body.refText || '').trim();
  const rawSpeed = Number(body.speed);
  const speed = (Number.isFinite(rawSpeed) ? Math.min(2, Math.max(0.5, rawSpeed)) : 1).toFixed(2);

  return tmpl
    .replaceAll('{{text}}', jsonEscapeInner(text))
    .replaceAll('{{emotion}}', jsonEscapeInner(emotion))
    .replaceAll('{{instruct}}', jsonEscapeInner(instruct))
    .replaceAll('{{voice}}', jsonEscapeInner(voice))
    .replaceAll('{{model}}', jsonEscapeInner(model))
    .replaceAll('{{ref_audio}}', jsonEscapeInner(refAudio))
    .replaceAll('{{ref_text}}', jsonEscapeInner(refText))
    .replaceAll('{{speed}}', speed);
}

function renderCustomGetUrl(endpoint, body, text) {
  const emotion = String(body.emotion || '').trim() || 'neutral';
  const instruct = String(body.instruct || '').trim() || emotion;
  const voice = String(body.voice || '').trim();
  const model = String(body.model || '').trim();
  const refAudio = String(body.refAudio || '').trim();
  const refText = String(body.refText || '').trim();
  const rawSpeed = Number(body.speed);
  const speed = (Number.isFinite(rawSpeed) ? Math.min(2, Math.max(0.5, rawSpeed)) : 1).toFixed(2);

  const hasText = endpoint.includes('{{text}}');
  const substituted = endpoint
    .replaceAll('{{text}}', encodeURIComponent(text))
    .replaceAll('{{emotion}}', encodeURIComponent(emotion))
    .replaceAll('{{instruct}}', encodeURIComponent(instruct))
    .replaceAll('{{voice}}', encodeURIComponent(voice))
    .replaceAll('{{model}}', encodeURIComponent(model))
    .replaceAll('{{ref_audio}}', encodeURIComponent(refAudio))
    .replaceAll('{{ref_text}}', encodeURIComponent(refText))
    .replaceAll('{{speed}}', encodeURIComponent(speed));

  if (hasText) return substituted;
  return `${substituted}${substituted.includes('?') ? '&' : '?'}text=${encodeURIComponent(text)}`;
}

function normalizeOpenAiTtsEndpoint(endpoint) {
  const trimmed = endpoint.trim().replace(/\/+$/, '');
  const lower = trimmed.toLowerCase();
  if (
    lower.endsWith('/audio/speech') ||
    lower.endsWith('/tts') ||
    lower.endsWith('/t2a_v2') ||
    lower.endsWith('/speech')
  ) {
    return trimmed;
  }
  if (lower.endsWith('/v1')) {
    return `${trimmed}/audio/speech`;
  }
  return `${trimmed}/v1/audio/speech`;
}

const HTTP_TTS_TIMEOUT_MS = 30_000;
const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HTTP_TTS_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err && typeof err === 'object' && err.name === 'AbortError') {
      throw new Error(`TTS 接口请求超时（>${HTTP_TTS_TIMEOUT_MS}ms）`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function synthesizeHttpDev(body) {
  const mode = String(body.mode || 'openai');
  const endpoint = String(body.endpoint || '').trim();
  const text = String(body.text || '').trim();
  if (!endpoint) throw new Error('未填写 TTS 接口地址');
  if (!text) throw new Error('待合成文本为空');

  const headers = {};
  if (body.apiKey && String(body.apiKey).trim()) {
    headers.Authorization = `Bearer ${String(body.apiKey).trim()}`;
  }

  let res;
  if (mode === 'custom-get') {
    const url = renderCustomGetUrl(endpoint, body, text);
    res = await fetchWithTimeout(url, { method: 'GET', headers });
  } else if (mode === 'custom-post') {
    headers['Content-Type'] = 'application/json';
    const tmpl = String(body.customBodyTemplate || '').trim();
    const defaultPayload = {
      text,
      text_lang: 'zh',
      voice: body.voice || '',
      speed: body.speed ?? 1.0,
    };
    if (body.emotion && String(body.emotion).trim()) {
      defaultPayload.emotion = String(body.emotion).trim();
    }
    if (body.instruct && String(body.instruct).trim()) {
      defaultPayload.instruct = String(body.instruct).trim();
    }
    if (body.refAudio && String(body.refAudio).trim()) {
      defaultPayload.ref_audio_path = String(body.refAudio).trim();
    }
    if (body.refText && String(body.refText).trim()) {
      defaultPayload.prompt_text = String(body.refText).trim();
    }
    const reqBody = tmpl
      ? renderCustomPostTemplate(tmpl, body, text)
      : JSON.stringify(defaultPayload);
    res = await fetchWithTimeout(endpoint, { method: 'POST', headers, body: reqBody });
  } else {
    headers['Content-Type'] = 'application/json';
    const finalUrl = normalizeOpenAiTtsEndpoint(endpoint);
    const instruct = typeof body.instruct === 'string' ? body.instruct.trim() : '';
    const buildPayload = (includeInstruct) => {
      const payload = {
        model: body.model || 'FunAudioLLM/CosyVoice2-0.5B',
        input: text,
        voice: body.voice || 'FunAudioLLM/CosyVoice2-0.5B:anna',
        response_format: 'mp3',
        speed: body.speed ?? 1.0,
      };
      if (includeInstruct && instruct) {
        payload.instructions = instruct;
      }
      return payload;
    };

    res = await fetchWithTimeout(finalUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(buildPayload(Boolean(instruct))),
    });
    if (instruct && (res.status === 400 || res.status === 422)) {
      res = await fetchWithTimeout(finalUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(buildPayload(false)),
      });
    }
  }

  if (!res.ok) {
    const errText = (await res.text().catch(() => '')).slice(0, 220);
    throw new Error(`TTS 接口返回 HTTP ${res.status}：${errText}`);
  }
  const ct = (res.headers.get('content-type') || 'audio/mpeg').split(';')[0].trim();
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length === 0) throw new Error('TTS 接口返回了空音频');
  const mimeType = ct.startsWith('audio/') ? ct : 'audio/mpeg';
  return { mimeType, audioBase64: buf.toString('base64') };
}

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

export function lofiTtsDevPlugin() {
  return {
    name: 'lofi-tts-dev-proxy',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'POST' || !req.url) return next();
        if (req.url !== '/__tts/http') return next();

        try {
          const payload = await readJsonBody(req);
          const result = await synthesizeHttpDev(payload);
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
