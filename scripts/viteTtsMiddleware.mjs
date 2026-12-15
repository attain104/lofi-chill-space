/**
 * Dev-only Vite middleware proxying Microsoft Edge Neural TTS (Sec-MS-GEC v2)
 * and OpenAI-compatible / local REST TTS requests without CORS restrictions.
 * In Tauri desktop production builds, the same protocol runs natively in Rust
 * (`src-tauri/src/tts.rs`).
 */
import crypto from 'node:crypto';
import tls from 'node:tls';

const BASE_HOST = 'speech.platform.bing.com';
const BASE_PATH = '/consumer/speech/synthesize/readaloud/edge/v1';
const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
const CHROMIUM_MAJOR_VERSION = '143';
const SEC_MS_GEC_VERSION = '2-143.0.3650.75';
const WIN_EPOCH = 11_644_473_600;
const S_TO_NS = 1e9;

let clockSkewSecs = 0;

// Exact FIPS 180-4 + Edge v2 DRM constants (1:1 with src-tauri/src/tts.rs)
const SHA256_INITIAL = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];
const SHA256_STATE = [
  0xfd9fbea2, 0x91243ce7, 0xbe499094, 0xcd2e1e0a,
  0x6c006f49, 0x04bd35ab, 0xfeb0a7e4, 0x03effbd2,
];
const SHA256_SCHEDULE = [
  0xeb24bf9e, 0x1558691f, 0xa0c09ee2, 0x0cfa32ba,
  0xa622ee8c, 0xd1dd9491, 0xc0dd25a0, 0xf9e70ab6,
  0xf0c31573, 0x7058ce4e, 0x7188e606, 0x00e5ab33,
  0xd258b060, 0x72766564,
];
const SHA256_ROUND_CONSTANTS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5,
  0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc,
  0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
  0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3,
  0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
  0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const SHA256_ADJUSTMENT = 0xc9dc06a7;
const SHA256_SIGMA0_ADJUSTMENT = 0x059c0b80;
const SHA256_SIGMA1_ADJUSTMENT = 0x000b92c0;

const CS64_COEFFICIENTS = [
  [0xe82e91b1, 0xb32700d0],
  [0x44de24c6, 0x88dff51d],
  [0x3beb65bc, 0x29514038],
  [0xc89c5933, 0xb328cbdf],
  [0x8d1ec211, 0xd405b4d5],
  [0x314ef5d5, 0x26e55f3c],
  [0xe92491b1, 0x607801c6],
  [0xf0a5b9d5, 0x82b2c1fb],
  [0x06064cf3, 0xfa51a3da],
  [0xda79fa60, 0x207cc464],
  [0xbed20560, 0x3c3c74f3],
  [0x89f9c9f8, 0xd2d14b61],
  [0x35fa38c6, 0xbb04a2c1],
  [0xcb49e3c6, 0xc5626167],
];
const CS64_FACTOR = 0x82893933;
const CS64_ADJUSTMENT0 = 0xf2f90b1a;
const CS64_ADJUSTMENT1 = 0x0b1a0000;

const u32 = (v) => v >>> 0;
const mul32 = (a, b) => Math.imul(a, b) >>> 0;
const rotr = (v, n) => u32((v >>> n) | (v << (32 - n)));
const rol16 = (v) => u32((v << 16) | (v >>> 16));
const sigma0 = (v) => u32(rotr(v, 7) ^ rotr(v, 18) ^ (v >>> 3));
const sigma1 = (v) => u32(rotr(v, 17) ^ rotr(v, 19) ^ (v >>> 10));

function expandSha256Schedule(words, firstWord) {
  for (let i = firstWord; i < 64; i++) {
    const val = u32(sigma1(words[i - 2]) + words[i - 7] + sigma0(words[i - 15]) + words[i - 16]);
    words.push(val);
  }
}

function sha256Rounds(state, words, firstRound) {
  let [a, b, c, d, e, f, g, h] = state;
  for (let i = firstRound; i < 64; i++) {
    const k = firstRound === 14 && i === 14 ? SHA256_ADJUSTMENT : SHA256_ROUND_CONSTANTS[i];
    const bigS1 = u32(rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25));
    const ch = u32(g ^ (e & (f ^ g)));
    const t1 = u32(h + bigS1 + ch + k + words[i]);
    const bigS0 = u32(rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22));
    const maj = u32((a & b) | (c & (a | b)));
    const t2 = u32(bigS0 + maj);

    h = g;
    g = f;
    f = e;
    e = u32(d + t1);
    d = c;
    c = b;
    b = a;
    a = u32(t1 + t2);
  }
  return [a, b, c, d, e, f, g, h];
}

function sha256Init(prefix7) {
  const words = new Array(14).fill(0);
  const w14 = u32((prefix7[0] << 16) | (prefix7[1] << 8) | prefix7[2]);
  const w15 = u32((prefix7[3] << 24) | (prefix7[4] << 16) | (prefix7[5] << 8) | prefix7[6]);
  words.push(w14, w15);

  for (let i = 16; i < 30; i++) {
    let val = SHA256_SCHEDULE[i - 16];
    if (i - 2 >= 14) {
      const s1 = sigma1(words[i - 2]);
      val = u32(val + (i === 16 ? u32(s1 ^ SHA256_SIGMA1_ADJUSTMENT) : s1));
    }
    if (i - 7 >= 14) {
      val = u32(val + words[i - 7]);
    }
    if (i - 15 >= 14) {
      const s0 = sigma0(words[i - 15]);
      val = u32(val + (i === 29 ? u32(s0 ^ SHA256_SIGMA0_ADJUSTMENT) : s0));
    }
    words.push(val);
  }

  const w30 = u32(
    sigma1(words[28]) +
      words[23] +
      sigma0(words[15]) +
      words[14] +
      SHA256_ADJUSTMENT -
      SHA256_ROUND_CONSTANTS[14],
  );
  words.push(w30);

  expandSha256Schedule(words, 31);
  const working = sha256Rounds(SHA256_STATE, words, 14);
  return SHA256_INITIAL.map((v, i) => u32(v + working[i]));
}

function sha256TokenDigest(data) {
  const length = 57 + data.length;
  const tail = data.subarray(7);
  const rem = (((55 - length) % 64) + 64) % 64;
  const padded = Buffer.alloc(tail.length + 1 + rem + 8);
  tail.copy(padded, 0);
  padded[tail.length] = 0x80;
  padded.writeBigUInt64BE(BigInt(length) * 8n, padded.length - 8);

  let state = sha256Init(data.subarray(0, 7));
  for (let off = 0; off < padded.length; off += 64) {
    const words = [];
    for (let i = 0; i < 16; i++) {
      words.push(padded.readUInt32BE(off + i * 4));
    }
    expandSha256Schedule(words, 16);
    const working = sha256Rounds(state, words, 0);
    state = state.map((v, i) => u32(v + working[i]));
  }

  const out = Buffer.alloc(32);
  for (let i = 0; i < 8; i++) {
    out.writeUInt32BE(state[i], i * 4);
  }
  return out;
}

function cs64Digest(data, digest) {
  const keyA = u32(digest.readUInt32LE(0) | 1);
  const keyB = u32(digest.readUInt32LE(4) | 1);
  const factors = [mul32(keyA, CS64_FACTOR), mul32(keyB, CS64_FACTOR)];

  const terms = CS64_COEFFICIENTS.map(([coeff], idx) => mul32(coeff, factors[idx % 2]));
  const offsets = CS64_COEFFICIENTS.map(([, off]) => off);

  const prefixed = Buffer.concat([Buffer.from([0]), data]);
  const padLen = (4 - (prefixed.length % 4)) % 4;
  const padded = padLen > 0 ? Buffer.concat([prefixed, Buffer.alloc(padLen)]) : prefixed;
  const words = [];
  for (let off = 0; off < padded.length; off += 4) {
    words.push(padded.readUInt32LE(off));
  }
  if (words.length % 2 === 1) words.push(0);

  for (let idx = 0; idx < words.length; idx++) {
    const word = words[idx];
    let term = mul32(word, idx % 2 === 0 ? keyA : keyB);
    let offset = mul32(rol16(word), idx % 2 === 0 ? 0xef0569fb : 0xc31713db);
    if (idx === 0) {
      term = u32(term + mul32(CS64_ADJUSTMENT0, factors[0]));
      offset = u32(offset + CS64_ADJUSTMENT1);
    }
    terms.push(term);
    offsets.push(offset);
  }

  let swapAcc = 0;
  let swapLast = 0;
  let state = 0;
  let acc = 0;

  for (let idx = 0; idx < terms.length; idx += 2) {
    const x = terms[idx];
    const y = terms[idx + 1];

    let t = rol16(u32(offsets[idx] + x));
    let q = mul32(t, 0x76f50f34);
    swapAcc = u32(swapAcc + u32(mul32(rol16(q), 0xc3efea97) + q));

    t = rol16(u32(offsets[idx + 1] + y));
    q = mul32(t, 0x1881ce3c);
    swapLast = u32(mul32(rol16(q), 0x35bd1ec9) + q);
    swapAcc = u32(swapAcc + swapLast);

    state = u32(mul32(state, keyA) + x);
    state = mul32(rol16(state), 0xcf98b111);
    state = mul32(rol16(state), 0x87085b9f);
    state = mul32(rol16(state), 0x12ceb96d);
    state = mul32(rol16(state), 0x257e1d83);
    acc = u32(acc + state);

    t = u32(mul32(state, keyB) + y);
    t = mul32(rol16(t), 0xa27416f5);
    t = mul32(rol16(t), 0xd38396ff);
    state = mul32(rol16(mul32(rol16(t), 0x7c932b89)), 0xbfa49f69);
    acc = u32(acc + state);
  }

  return [u32(swapLast ^ state), u32(swapAcc ^ acc)];
}

export function generateSecMsGecV2(unixTimestamp) {
  let ticks = unixTimestamp + WIN_EPOCH;
  ticks -= ticks % 300;
  ticks *= S_TO_NS / 100;
  const payload = `${Math.round(ticks)}${TRUSTED_CLIENT_TOKEN}`;
  const data = Buffer.from(payload, 'ascii');
  const sha = sha256TokenDigest(data);
  const [w0, w1] = cs64Digest(data, sha);
  const cs = Buffer.alloc(8);
  cs.writeUInt32LE(w0, 0);
  cs.writeUInt32LE(w1, 4);
  return `${cs.toString('hex').toUpperCase()}-${sha.toString('hex').toUpperCase()}`;
}

function formatEdgeVoice(voice) {
  const trimmed = String(voice || 'zh-CN-XiaoyiNeural').trim();
  if (trimmed.startsWith('Microsoft Server Speech Text to Speech Voice')) return trimmed;
  const parts = trimmed.split('-');
  if (parts.length >= 3) {
    const locale = parts.slice(0, -1).join('-');
    const name = parts[parts.length - 1];
    return `Microsoft Server Speech Text to Speech Voice (${locale}, ${name})`;
  }
  return `Microsoft Server Speech Text to Speech Voice (zh-CN, ${trimmed})`;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildMaskedWsFrame(opcode, payloadBuf) {
  const mask = crypto.randomBytes(4);
  const len = payloadBuf.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  const masked = Buffer.alloc(len);
  for (let i = 0; i < len; i++) {
    masked[i] = payloadBuf[i] ^ mask[i & 3];
  }
  return Buffer.concat([header, mask, masked]);
}

function normalizeEdgeStyle(style) {
  const trimmed = String(style || '').trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === 'general' || lower === 'neutral') return null;
  return trimmed;
}

export function buildEdgeSsml(text, voice, rate, pitch, style = null, styleDegree = null) {
  const safeVoice = escapeXml(formatEdgeVoice(voice));
  const safeRate = escapeXml(String(rate || '+0%').trim() || '+0%');
  const safePitch = escapeXml(String(pitch || '+0Hz').trim() || '+0Hz');
  const prosody = `<prosody pitch='${safePitch}' rate='${safeRate}' volume='+0%'>${escapeXml(text)}</prosody>`;

  const activeStyle = normalizeEdgeStyle(style);
  if (activeStyle) {
    const safeStyle = escapeXml(activeStyle);
    const numDeg = Number(styleDegree);
    const degreeAttr =
      styleDegree !== null && styleDegree !== undefined && Number.isFinite(numDeg)
        ? ` styledegree='${Math.min(2, Math.max(0.01, numDeg)).toFixed(2)}'`
        : '';
    return (
      `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xmlns:mstts='https://www.w3.org/2001/mstts' xml:lang='en-US'>` +
      `<voice name='${safeVoice}'><mstts:express-as style='${safeStyle}'${degreeAttr}>${prosody}</mstts:express-as></voice></speak>`
    );
  }

  return (
    `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>` +
    `<voice name='${safeVoice}'>${prosody}</voice></speak>`
  );
}

function runEdgeTtsOnce(text, voice, rate, pitch, style = null, styleDegree = null) {
  return new Promise((resolve, reject) => {
    const connId = crypto.randomBytes(16).toString('hex');
    const muid = crypto.randomBytes(16).toString('hex').toUpperCase();
    const nowSec = Date.now() / 1000 + clockSkewSecs;
    const secMsGec = generateSecMsGecV2(nowSec);
    const reqPath = `${BASE_PATH}?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&ConnectionId=${connId}&Sec-MS-GEC=${secMsGec}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;
    const wsKey = crypto.randomBytes(16).toString('base64');

    const socket = tls.connect(443, BASE_HOST, { servername: BASE_HOST });
    socket.setTimeout(22_000);

    let handshakeDone = false;
    let recvBuf = Buffer.alloc(0);
    const audioChunks = [];
    let settled = false;

    const finish = (err, data, skewOverride = null) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      if (err) {
        const e = new Error(err);
        e.skewOverride = skewOverride;
        reject(e);
      } else {
        resolve(data);
      }
    };

    socket.on('timeout', () => finish('Edge TTS 响应超时'));
    socket.on('error', (err) => finish(`Edge TTS 网络连接失败：${err.message}`));

    socket.on('secureConnect', () => {
      const upgradeReq = [
        `GET ${reqPath} HTTP/1.1`,
        `Host: ${BASE_HOST}`,
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Key: ${wsKey}`,
        'Sec-WebSocket-Version: 13',
        'Pragma: no-cache',
        'Cache-Control: no-cache',
        'Origin: chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'Accept-Encoding: identity',
        'Accept-Language: en-US,en;q=0.9',
        `User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_MAJOR_VERSION}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR_VERSION}.0.0.0`,
        `Cookie: muid=${muid};`,
        '',
        '',
      ].join('\r\n');
      socket.write(upgradeReq);
    });

    socket.on('data', (chunk) => {
      recvBuf = Buffer.concat([recvBuf, chunk]);

      if (!handshakeDone) {
        const sep = recvBuf.indexOf('\r\n\r\n');
        if (sep === -1) return;
        const headerText = recvBuf.subarray(0, sep).toString('utf8');
        recvBuf = recvBuf.subarray(sep + 4);

        const firstLine = headerText.split('\r\n')[0] || '';
        if (!firstLine.includes(' 101 ')) {
          let newSkew = null;
          const dateMatch = headerText.match(/^date:\s*(.+)$/im);
          if (dateMatch) {
            const srvMs = Date.parse(dateMatch[1].trim());
            if (!Number.isNaN(srvMs)) {
              newSkew = Math.round((srvMs - Date.now()) / 1000);
            }
          }
          finish(`Edge TTS 握手被拒 (${firstLine})`, null, newSkew);
          return;
        }

        handshakeDone = true;
        const ts = new Date().toUTCString();
        const configMsg =
          `X-Timestamp:${ts}\r\n` +
          `Content-Type:application/json; charset=utf-8\r\n` +
          `Path:speech.config\r\n\r\n` +
          `{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`;

        const reqId = crypto.randomBytes(16).toString('hex');
        const ssml = buildEdgeSsml(text, voice, rate, pitch, style, styleDegree);
        const ssmlMsg =
          `X-RequestId:${reqId}\r\n` +
          `Content-Type:application/ssml+xml\r\n` +
          `X-Timestamp:${ts}Z\r\n` +
          `Path:ssml\r\n\r\n` +
          ssml;

        socket.write(buildMaskedWsFrame(0x1, Buffer.from(configMsg, 'utf8')));
        socket.write(buildMaskedWsFrame(0x1, Buffer.from(ssmlMsg, 'utf8')));
      }

      // Parse incoming RFC6455 frames
      while (recvBuf.length >= 2) {
        const b0 = recvBuf[0];
        const b1 = recvBuf[1];
        const opcode = b0 & 0x0f;
        const masked = (b1 & 0x80) !== 0;
        let payloadLen = b1 & 0x7f;
        let offset = 2;

        if (payloadLen === 126) {
          if (recvBuf.length < 4) return;
          payloadLen = recvBuf.readUInt16BE(2);
          offset = 4;
        } else if (payloadLen === 127) {
          if (recvBuf.length < 10) return;
          payloadLen = Number(recvBuf.readBigUInt64BE(2));
          offset = 10;
        }
        const maskLen = masked ? 4 : 0;
        if (recvBuf.length < offset + maskLen + payloadLen) return;

        let payload = recvBuf.subarray(offset + maskLen, offset + maskLen + payloadLen);
        if (masked) {
          const m = recvBuf.subarray(offset, offset + 4);
          const unmasked = Buffer.alloc(payloadLen);
          for (let i = 0; i < payloadLen; i++) unmasked[i] = payload[i] ^ m[i & 3];
          payload = unmasked;
        }
        recvBuf = recvBuf.subarray(offset + maskLen + payloadLen);

        if (opcode === 0x1) {
          const textFrame = payload.toString('utf8');
          if (textFrame.includes('Path:turn.end')) {
            const full = Buffer.concat(audioChunks);
            if (full.length === 0) {
              finish('Edge TTS 未返回音频数据');
            } else {
              finish(null, full);
            }
            return;
          }
        } else if (opcode === 0x2) {
          if (payload.length >= 2) {
            const headerLen = payload.readUInt16BE(0);
            if (2 + headerLen < payload.length) {
              const hdr = payload.subarray(2, 2 + headerLen).toString('utf8');
              if (hdr.includes('Path:audio')) {
                audioChunks.push(Buffer.from(payload.subarray(2 + headerLen)));
              }
            }
          }
        } else if (opcode === 0x9) {
          // Ping -> Pong
          socket.write(buildMaskedWsFrame(0xa, payload));
        } else if (opcode === 0x8) {
          const full = Buffer.concat(audioChunks);
          if (full.length > 0) finish(null, full);
          else finish('Edge TTS 连接已提前关闭');
          return;
        }
      }
    });

    socket.on('close', () => {
      if (!settled) {
        const full = Buffer.concat(audioChunks);
        if (full.length > 0) finish(null, full);
        else finish('Edge TTS 连接中断且无音频返回');
      }
    });
  });
}

async function runEdgeWithSkewRetry(text, voice, rate, pitch, style, styleDegree) {
  try {
    return await runEdgeTtsOnce(text, voice, rate, pitch, style, styleDegree);
  } catch (err) {
    if (typeof err?.skewOverride === 'number') {
      clockSkewSecs = err.skewOverride;
      return await runEdgeTtsOnce(text, voice, rate, pitch, style, styleDegree);
    }
    throw err;
  }
}

async function synthesizeEdgeDev(body) {
  const text = String(body.text || '').trim();
  if (!text) throw new Error('待合成文本为空');
  const voice = String(body.voice || 'zh-CN-XiaoyiNeural');
  const rate = String(body.rate || '+0%');
  const pitch = String(body.pitch || '+0Hz');
  const activeStyle = normalizeEdgeStyle(body.style);
  const styleDegree = body.styleDegree ?? null;

  let audio;
  try {
    audio = await runEdgeWithSkewRetry(text, voice, rate, pitch, activeStyle, styleDegree);
  } catch (err) {
    if (activeStyle) {
      // Gracefully fall back to plain prosody if Edge rejects <mstts:express-as> for this voice
      audio = await runEdgeWithSkewRetry(text, voice, rate, pitch, null, null);
    } else {
      throw err;
    }
  }
  return { mimeType: 'audio/mpeg', audioBase64: audio.toString('base64') };
}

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
        if (req.url !== '/__tts/edge' && req.url !== '/__tts/http') return next();

        try {
          const payload = await readJsonBody(req);
          const result =
            req.url === '/__tts/edge'
              ? await synthesizeEdgeDev(payload)
              : await synthesizeHttpDev(payload);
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
