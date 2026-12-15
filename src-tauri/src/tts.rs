use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use chrono::{DateTime, Utc};
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use std::sync::{
    atomic::{AtomicI64, Ordering},
    OnceLock,
};
use std::time::Duration;
use tokio_tungstenite::{
    connect_async,
    tungstenite::{
        client::IntoClientRequest,
        http::{HeaderValue, StatusCode},
        Error as WsError, Message,
    },
};
use uuid::Uuid;

const BASE_URL: &str = "speech.platform.bing.com/consumer/speech/synthesize/readaloud";
const TRUSTED_CLIENT_TOKEN: &str = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const CHROMIUM_MAJOR_VERSION: &str = "143";
const SEC_MS_GEC_VERSION: &str = "2-143.0.3650.75";

const WIN_EPOCH: f64 = 11_644_473_600.0;
const S_TO_NS: f64 = 1e9;

static CLOCK_SKEW_SECS: AtomicI64 = AtomicI64::new(0);
static HTTP_CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();

fn http_client() -> Result<&'static reqwest::Client, String> {
    match HTTP_CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_secs(30))
            .build()
            .map_err(|e| format!("初始化 HTTP 客户端失败: {}", e))
    }) {
        Ok(client) => Ok(client),
        Err(msg) => Err(msg.clone()),
    }
}

// Exact FIPS 180-4 + Edge v2 DRM constants (ported 1:1 from rany2/edge-tts drm.py)
const SHA256_INITIAL: [u32; 8] = [
    0x6A09E667, 0xBB67AE85, 0x3C6EF372, 0xA54FF53A,
    0x510E527F, 0x9B05688C, 0x1F83D9AB, 0x5BE0CD19,
];

const SHA256_STATE: [u32; 8] = [
    0xFD9FBEA2, 0x91243CE7, 0xBE499094, 0xCD2E1E0A,
    0x6C006F49, 0x04BD35AB, 0xFEB0A7E4, 0x03EFFBD2,
];

const SHA256_SCHEDULE: [u32; 14] = [
    0xEB24BF9E, 0x1558691F, 0xA0C09EE2, 0x0CFA32BA,
    0xA622EE8C, 0xD1DD9491, 0xC0DD25A0, 0xF9E70AB6,
    0xF0C31573, 0x7058CE4E, 0x7188E606, 0x00E5AB33,
    0xD258B060, 0x72766564,
];

const SHA256_ROUND_CONSTANTS: [u32; 64] = [
    0x428A2F98, 0x71374491, 0xB5C0FBCF, 0xE9B5DBA5,
    0x3956C25B, 0x59F111F1, 0x923F82A4, 0xAB1C5ED5,
    0xD807AA98, 0x12835B01, 0x243185BE, 0x550C7DC3,
    0x72BE5D74, 0x80DEB1FE, 0x9BDC06A7, 0xC19BF174,
    0xE49B69C1, 0xEFBE4786, 0x0FC19DC6, 0x240CA1CC,
    0x2DE92C6F, 0x4A7484AA, 0x5CB0A9DC, 0x76F988DA,
    0x983E5152, 0xA831C66D, 0xB00327C8, 0xBF597FC7,
    0xC6E00BF3, 0xD5A79147, 0x06CA6351, 0x14292967,
    0x27B70A85, 0x2E1B2138, 0x4D2C6DFC, 0x53380D13,
    0x650A7354, 0x766A0ABB, 0x81C2C92E, 0x92722C85,
    0xA2BFE8A1, 0xA81A664B, 0xC24B8B70, 0xC76C51A3,
    0xD192E819, 0xD6990624, 0xF40E3585, 0x106AA070,
    0x19A4C116, 0x1E376C08, 0x2748774C, 0x34B0BCB5,
    0x391C0CB3, 0x4ED8AA4A, 0x5B9CCA4F, 0x682E6FF3,
    0x748F82EE, 0x78A5636F, 0x84C87814, 0x8CC70208,
    0x90BEFFFA, 0xA4506CEB, 0xBEF9A3F7, 0xC67178F2,
];

const SHA256_ADJUSTMENT: u32 = 0xC9DC06A7;
const SHA256_SIGMA0_ADJUSTMENT: u32 = 0x059C0B80;
const SHA256_SIGMA1_ADJUSTMENT: u32 = 0x000B92C0;

const CS64_COEFFICIENTS: [(u32, u32); 14] = [
    (0xE82E91B1, 0xB32700D0),
    (0x44DE24C6, 0x88DFF51D),
    (0x3BEB65BC, 0x29514038),
    (0xC89C5933, 0xB328CBDF),
    (0x8D1EC211, 0xD405B4D5),
    (0x314EF5D5, 0x26E55F3C),
    (0xE92491B1, 0x607801C6),
    (0xF0A5B9D5, 0x82B2C1FB),
    (0x06064CF3, 0xFA51A3DA),
    (0xDA79FA60, 0x207CC464),
    (0xBED20560, 0x3C3C74F3),
    (0x89F9C9F8, 0xD2D14B61),
    (0x35FA38C6, 0xBB04A2C1),
    (0xCB49E3C6, 0xC5626167),
];

const CS64_FACTOR: u32 = 0x82893933;
const CS64_ADJUSTMENT0: u32 = 0xF2F90B1A;
const CS64_ADJUSTMENT1: u32 = 0x0B1A0000;

#[inline]
fn rol16(v: u32) -> u32 {
    v.rotate_left(16)
}

#[inline]
fn sigma0(v: u32) -> u32 {
    v.rotate_right(7) ^ v.rotate_right(18) ^ (v >> 3)
}

#[inline]
fn sigma1(v: u32) -> u32 {
    v.rotate_right(17) ^ v.rotate_right(19) ^ (v >> 10)
}

fn expand_sha256_schedule(words: &mut Vec<u32>, first_word: usize) {
    for idx in first_word..64 {
        let s1 = sigma1(words[idx - 2]);
        let s0 = sigma0(words[idx - 15]);
        let val = s1
            .wrapping_add(words[idx - 7])
            .wrapping_add(s0)
            .wrapping_add(words[idx - 16]);
        words.push(val);
    }
}

fn sha256_rounds(state: [u32; 8], words: &[u32], first_round: usize) -> [u32; 8] {
    let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = state;
    for idx in first_round..64 {
        let k = if first_round == 14 && idx == 14 {
            SHA256_ADJUSTMENT
        } else {
            SHA256_ROUND_CONSTANTS[idx]
        };
        let big_s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
        let ch = g ^ (e & (f ^ g));
        let t1 = h
            .wrapping_add(big_s1)
            .wrapping_add(ch)
            .wrapping_add(k)
            .wrapping_add(words[idx]);
        let big_s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
        let maj = (a & b) | (c & (a | b));
        let t2 = big_s0.wrapping_add(maj);

        h = g;
        g = f;
        f = e;
        e = d.wrapping_add(t1);
        d = c;
        c = b;
        b = a;
        a = t1.wrapping_add(t2);
    }
    [a, b, c, d, e, f, g, h]
}

fn sha256_init(prefix7: &[u8]) -> [u32; 8] {
    let mut words = vec![0u32; 14];
    let w14 = ((prefix7[0] as u32) << 16) | ((prefix7[1] as u32) << 8) | (prefix7[2] as u32);
    let w15 = u32::from_be_bytes([prefix7[3], prefix7[4], prefix7[5], prefix7[6]]);
    words.push(w14);
    words.push(w15);

    for idx in 16..30 {
        let mut value = SHA256_SCHEDULE[idx - 16];
        if idx - 2 >= 14 {
            let s1 = sigma1(words[idx - 2]);
            value = value.wrapping_add(if idx == 16 {
                s1 ^ SHA256_SIGMA1_ADJUSTMENT
            } else {
                s1
            });
        }
        if idx - 7 >= 14 {
            value = value.wrapping_add(words[idx - 7]);
        }
        if idx - 15 >= 14 {
            let s0 = sigma0(words[idx - 15]);
            value = value.wrapping_add(if idx == 29 {
                s0 ^ SHA256_SIGMA0_ADJUSTMENT
            } else {
                s0
            });
        }
        words.push(value);
    }

    let w30 = sigma1(words[28])
        .wrapping_add(words[23])
        .wrapping_add(sigma0(words[15]))
        .wrapping_add(words[14])
        .wrapping_add(SHA256_ADJUSTMENT)
        .wrapping_sub(SHA256_ROUND_CONSTANTS[14]);
    words.push(w30);

    expand_sha256_schedule(&mut words, 31);
    let working = sha256_rounds(SHA256_STATE, &words, 14);
    let mut out = [0u32; 8];
    for i in 0..8 {
        out[i] = SHA256_INITIAL[i].wrapping_add(working[i]);
    }
    out
}

fn sha256_token_digest(data: &[u8]) -> [u8; 32] {
    let length = 57 + data.len();
    let mut padded = Vec::with_capacity(data.len() + 72);
    padded.extend_from_slice(&data[7..]);
    padded.push(0x80);
    let rem = (55isize - (length as isize)).rem_euclid(64) as usize;
    padded.resize(padded.len() + rem, 0);
    padded.extend_from_slice(&((length as u64) * 8).to_be_bytes());

    let mut state = sha256_init(&data[..7]);
    for chunk in padded.as_chunks::<64>().0 {
        let mut words = Vec::with_capacity(64);
        for &word_bytes in chunk.as_chunks::<4>().0 {
            words.push(u32::from_be_bytes(word_bytes));
        }
        expand_sha256_schedule(&mut words, 16);
        let working = sha256_rounds(state, &words, 0);
        for i in 0..8 {
            state[i] = state[i].wrapping_add(working[i]);
        }
    }

    let mut out = [0u8; 32];
    for (i, w) in state.iter().enumerate() {
        out[i * 4..i * 4 + 4].copy_from_slice(&w.to_be_bytes());
    }
    out
}

fn words_le4_even(data: &[u8]) -> Vec<u32> {
    let mut padded = data.to_vec();
    let pad_len = (4 - (padded.len() % 4)) % 4;
    padded.resize(padded.len() + pad_len, 0);
    let mut words: Vec<u32> = padded
        .as_chunks::<4>()
        .0
        .iter()
        .map(|&c| u32::from_le_bytes(c))
        .collect();
    if words.len() % 2 == 1 {
        words.push(0);
    }
    words
}

fn cs64_digest(data: &[u8], digest: &[u8; 32]) -> (u32, u32) {
    let key_a = u32::from_le_bytes([digest[0], digest[1], digest[2], digest[3]]) | 1;
    let key_b = u32::from_le_bytes([digest[4], digest[5], digest[6], digest[7]]) | 1;
    let factors = [
        key_a.wrapping_mul(CS64_FACTOR),
        key_b.wrapping_mul(CS64_FACTOR),
    ];

    let mut terms: Vec<u32> = CS64_COEFFICIENTS
        .iter()
        .enumerate()
        .map(|(idx, &(coeff, _))| coeff.wrapping_mul(factors[idx % 2]))
        .collect();
    let mut offsets: Vec<u32> = CS64_COEFFICIENTS.iter().map(|&(_, off)| off).collect();

    let mut prefixed = Vec::with_capacity(data.len() + 1);
    prefixed.push(0);
    prefixed.extend_from_slice(data);

    for (idx, word) in words_le4_even(&prefixed).into_iter().enumerate() {
        let mut term = word.wrapping_mul(if idx % 2 == 0 { key_a } else { key_b });
        let mut offset = rol16(word).wrapping_mul(if idx % 2 == 0 {
            0xEF0569FB
        } else {
            0xC31713DB
        });
        if idx == 0 {
            term = term.wrapping_add(CS64_ADJUSTMENT0.wrapping_mul(factors[0]));
            offset = offset.wrapping_add(CS64_ADJUSTMENT1);
        }
        terms.push(term);
        offsets.push(offset);
    }

    let mut swap_acc: u32 = 0;
    let mut swap_last: u32 = 0;
    let mut state: u32 = 0;
    let mut acc: u32 = 0;

    for idx in (0..terms.len()).step_by(2) {
        let x = terms[idx];
        let y = terms[idx + 1];

        let t = rol16(offsets[idx].wrapping_add(x));
        let q = t.wrapping_mul(0x76F50F34);
        swap_acc = swap_acc.wrapping_add(rol16(q).wrapping_mul(0xC3EFEA97).wrapping_add(q));

        let t = rol16(offsets[idx + 1].wrapping_add(y));
        let q = t.wrapping_mul(0x1881CE3C);
        swap_last = rol16(q).wrapping_mul(0x35BD1EC9).wrapping_add(q);
        swap_acc = swap_acc.wrapping_add(swap_last);

        state = state.wrapping_mul(key_a).wrapping_add(x);
        state = rol16(state).wrapping_mul(0xCF98B111);
        state = rol16(state).wrapping_mul(0x87085B9F);
        state = rol16(state).wrapping_mul(0x12CEB96D);
        state = rol16(state).wrapping_mul(0x257E1D83);
        acc = acc.wrapping_add(state);

        let t = state.wrapping_mul(key_b).wrapping_add(y);
        let t = rol16(t).wrapping_mul(0xA27416F5);
        let t = rol16(t).wrapping_mul(0xD38396FF);
        state = rol16(rol16(t).wrapping_mul(0x7C932B89)).wrapping_mul(0xBFA49F69);
        acc = acc.wrapping_add(state);
    }

    (swap_last ^ state, swap_acc ^ acc)
}

fn hex_upper(bytes: &[u8]) -> String {
    let mut s = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        use std::fmt::Write;
        let _ = write!(s, "{:02X}", b);
    }
    s
}

pub fn generate_sec_ms_gec_v2(unix_timestamp: f64) -> String {
    let mut ticks = unix_timestamp + WIN_EPOCH;
    ticks -= ticks % 300.0;
    ticks *= S_TO_NS / 100.0;
    let payload = format!("{:.0}{}", ticks, TRUSTED_CLIENT_TOKEN);
    let data = payload.as_bytes();
    let sha = sha256_token_digest(data);
    let (w0, w1) = cs64_digest(data, &sha);
    let mut cs_bytes = [0u8; 8];
    cs_bytes[0..4].copy_from_slice(&w0.to_le_bytes());
    cs_bytes[4..8].copy_from_slice(&w1.to_le_bytes());
    format!("{}-{}", hex_upper(&cs_bytes), hex_upper(&sha))
}

fn current_adjusted_unix_secs() -> f64 {
    let now = Utc::now().timestamp() as f64;
    now + (CLOCK_SKEW_SECS.load(Ordering::Relaxed) as f64)
}

fn format_edge_voice(voice: &str) -> String {
    let trimmed = voice.trim();
    if trimmed.starts_with("Microsoft Server Speech Text to Speech Voice") {
        return trimmed.to_string();
    }
    // Convert short name e.g. "zh-CN-XiaoyiNeural" -> "Microsoft Server Speech Text to Speech Voice (zh-CN, XiaoyiNeural)"
    let parts: Vec<&str> = trimmed.split('-').collect();
    if parts.len() >= 3 {
        let locale = parts[..parts.len() - 1].join("-");
        let name = parts[parts.len() - 1];
        return format!(
            "Microsoft Server Speech Text to Speech Voice ({}, {})",
            locale, name
        );
    }
    format!(
        "Microsoft Server Speech Text to Speech Voice (zh-CN, {})",
        trimmed
    )
}

fn xml_escape(text: &str) -> String {
    let mut out = String::with_capacity(text.len() + 16);
    for ch in text.chars() {
        match ch {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&apos;"),
            c if c.is_control() && c != '\n' && c != '\r' && c != '\t' => {}
            c => out.push(c),
        }
    }
    out
}

fn normalize_edge_style(style: Option<&str>) -> Option<String> {
    let trimmed = style?.trim();
    if trimmed.is_empty() {
        return None;
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower == "general" || lower == "neutral" {
        return None;
    }
    Some(trimmed.to_string())
}

fn build_edge_ssml_with_style(
    text: &str,
    voice: &str,
    rate: &str,
    pitch: &str,
    style: Option<&str>,
    style_degree: Option<f32>,
) -> String {
    let full_voice = xml_escape(&format_edge_voice(voice));
    let escaped_text = xml_escape(text);
    let safe_rate = xml_escape(if rate.trim().is_empty() {
        "+0%"
    } else {
        rate.trim()
    });
    let safe_pitch = xml_escape(if pitch.trim().is_empty() {
        "+0Hz"
    } else {
        pitch.trim()
    });
    let prosody = format!(
        "<prosody pitch='{}' rate='{}' volume='+0%'>{}</prosody>",
        safe_pitch, safe_rate, escaped_text
    );

    if let Some(active_style) = normalize_edge_style(style) {
        let safe_style = xml_escape(&active_style);
        let degree_attr = match style_degree {
            Some(deg) if deg.is_finite() => {
                format!(" styledegree='{:.2}'", deg.clamp(0.01, 2.0))
            }
            _ => String::new(),
        };
        return format!(
            "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xmlns:mstts='https://www.w3.org/2001/mstts' xml:lang='en-US'>\
             <voice name='{}'><mstts:express-as style='{}'{}>{}</mstts:express-as></voice></speak>",
            full_voice, safe_style, degree_attr, prosody
        );
    }

    format!(
        "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>\
         <voice name='{}'>{}</voice></speak>",
        full_voice, prosody
    )
}

#[cfg(test)]
fn build_edge_ssml(text: &str, voice: &str, rate: &str, pitch: &str) -> String {
    build_edge_ssml_with_style(text, voice, rate, pitch, None, None)
}

fn date_to_edge_string() -> String {
    Utc::now()
        .format("%a %b %d %Y %H:%M:%S GMT+0000 (Coordinated Universal Time)")
        .to_string()
}

fn build_ws_url() -> String {
    let conn_id = Uuid::new_v4().simple().to_string();
    let gec = generate_sec_ms_gec_v2(current_adjusted_unix_secs());
    format!(
        "wss://{}/edge/v1?TrustedClientToken={}&ConnectionId={}&Sec-MS-GEC={}&Sec-MS-GEC-Version={}",
        BASE_URL, TRUSTED_CLIENT_TOKEN, conn_id, gec, SEC_MS_GEC_VERSION
    )
}

async fn run_edge_tts_once(
    text: &str,
    voice: &str,
    rate: &str,
    pitch: &str,
    style: Option<&str>,
    style_degree: Option<f32>,
) -> Result<Vec<u8>, (String, Option<i64>)> {
    let url = build_ws_url();
    let mut req = url
        .into_client_request()
        .map_err(|e| (format!("Invalid Edge WS request: {}", e), None))?;

    let ua = format!(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/{}.0.0.0 Safari/537.36 Edg/{}.0.0.0",
        CHROMIUM_MAJOR_VERSION, CHROMIUM_MAJOR_VERSION
    );
    let muid = Uuid::new_v4().simple().to_string().to_uppercase();
    let cookie = format!("muid={};", muid);

    let headers = req.headers_mut();
    headers.insert("Pragma", HeaderValue::from_static("no-cache"));
    headers.insert("Cache-Control", HeaderValue::from_static("no-cache"));
    headers.insert(
        "Origin",
        HeaderValue::from_static("chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold"),
    );
    headers.insert(
        "Accept-Language",
        HeaderValue::from_static("en-US,en;q=0.9"),
    );
    if let Ok(v) = HeaderValue::from_str(&ua) {
        headers.insert("User-Agent", v);
    }
    if let Ok(v) = HeaderValue::from_str(&cookie) {
        headers.insert("Cookie", v);
    }

    let connect_res = tokio::time::timeout(Duration::from_secs(12), connect_async(req))
        .await
        .map_err(|_| ("连接 Edge 语音服务超时".to_string(), None))?;

    let (mut ws, _) = match connect_res {
        Ok(pair) => pair,
        Err(WsError::Http(resp)) => {
            let status = resp.status();
            let mut server_skew: Option<i64> = None;
            if status == StatusCode::FORBIDDEN {
                if let Some(date_hdr) = resp.headers().get("date").and_then(|v| v.to_str().ok()) {
                    if let Ok(dt) = DateTime::parse_from_rfc2822(date_hdr) {
                        let server_unix = dt.timestamp();
                        let local_unix = Utc::now().timestamp();
                        server_skew = Some(server_unix - local_unix);
                    }
                }
            }
            return Err((format!("Edge 语音握手失败: HTTP {}", status), server_skew));
        }
        Err(e) => return Err((format!("Edge 语音连接失败: {}", e), None)),
    };

    let ts = date_to_edge_string();
    let speech_cfg = format!(
        "X-Timestamp:{}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n\
        {{\"context\":{{\"synthesis\":{{\"audio\":{{\"metadataoptions\":{{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"false\"}},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}}}}}\r\n",
        ts
    );
    ws.send(Message::Text(speech_cfg))
        .await
        .map_err(|e| (format!("发送语音配置失败: {}", e), None))?;

    let ssml = build_edge_ssml_with_style(text, voice, rate, pitch, style, style_degree);
    let req_id = Uuid::new_v4().simple().to_string();
    let ssml_msg = format!(
        "X-RequestId:{}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:{}Z\r\nPath:ssml\r\n\r\n{}",
        req_id,
        date_to_edge_string(),
        ssml
    );
    ws.send(Message::Text(ssml_msg))
        .await
        .map_err(|e| (format!("发送 SSML 失败: {}", e), None))?;

    let mut audio_bytes: Vec<u8> = Vec::with_capacity(32 * 1024);
    let read_res = tokio::time::timeout(Duration::from_secs(20), async {
        while let Some(msg) = ws.next().await {
            match msg {
                Ok(Message::Binary(bin)) => {
                    if bin.len() < 2 {
                        continue;
                    }
                    let hdr_len = u16::from_be_bytes([bin[0], bin[1]]) as usize;
                    if bin.len() < 2 + hdr_len {
                        continue;
                    }
                    let hdr_str = std::str::from_utf8(&bin[2..2 + hdr_len]).unwrap_or("");
                    if hdr_str.contains("Path:audio") {
                        audio_bytes.extend_from_slice(&bin[2 + hdr_len..]);
                    }
                }
                Ok(Message::Text(txt)) => {
                    if txt.contains("Path:turn.end") {
                        break;
                    }
                }
                Ok(Message::Close(_)) => break,
                Err(e) => return Err(format!("接收语音流出错: {}", e)),
                _ => {}
            }
        }
        Ok(())
    })
    .await;

    let _ = ws.close(None).await;

    match read_res {
        Ok(Ok(())) => {}
        Ok(Err(e)) => return Err((e, None)),
        Err(_) => return Err(("接收 Edge 语音音频超时".to_string(), None)),
    }

    if audio_bytes.is_empty() {
        return Err(("Edge 语音未返回有效音频数据".to_string(), None));
    }

    Ok(audio_bytes)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsAudioResult {
    pub mime_type: String,
    pub audio_base64: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeTtsRequest {
    pub text: String,
    pub voice: String,
    pub rate: Option<String>,
    pub pitch: Option<String>,
    pub style: Option<String>,
    pub style_degree: Option<f32>,
}

async fn run_edge_tts_with_skew_retry(
    text: &str,
    voice: &str,
    rate: &str,
    pitch: &str,
    style: Option<&str>,
    style_degree: Option<f32>,
) -> Result<Vec<u8>, String> {
    match run_edge_tts_once(text, voice, rate, pitch, style, style_degree).await {
        Ok(bytes) => Ok(bytes),
        Err((_err_msg, Some(new_skew))) => {
            // Auto-correct local clock skew from Microsoft's HTTP Date header and retry once!
            CLOCK_SKEW_SECS.store(new_skew, Ordering::Relaxed);
            run_edge_tts_once(text, voice, rate, pitch, style, style_degree)
                .await
                .map_err(|(e, _)| e)
        }
        Err((err_msg, None)) => Err(err_msg),
    }
}

#[tauri::command]
pub async fn synthesize_edge_tts(req: EdgeTtsRequest) -> Result<TtsAudioResult, String> {
    let trimmed = req.text.trim();
    if trimmed.is_empty() {
        return Err("待合成文本为空".to_string());
    }
    let rate = req.rate.as_deref().unwrap_or("+0%");
    let pitch = req.pitch.as_deref().unwrap_or("+0Hz");
    let active_style = normalize_edge_style(req.style.as_deref());

    let bytes = match run_edge_tts_with_skew_retry(
        trimmed,
        &req.voice,
        rate,
        pitch,
        active_style.as_deref(),
        req.style_degree,
    )
    .await
    {
        Ok(audio) => audio,
        Err(_err) if active_style.is_some() => {
            // Gracefully fall back to plain prosody if Edge rejects <mstts:express-as> for this voice
            run_edge_tts_with_skew_retry(trimmed, &req.voice, rate, pitch, None, None).await?
        }
        Err(err) => return Err(err),
    };

    Ok(TtsAudioResult {
        mime_type: "audio/mpeg".to_string(),
        audio_base64: B64.encode(&bytes),
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpTtsRequest {
    /** 'openai' | 'custom-get' | 'custom-post' */
    pub mode: String,
    pub endpoint: String,
    pub api_key: Option<String>,
    pub model: Option<String>,
    pub voice: Option<String>,
    pub text: String,
    pub speed: Option<f32>,
    /** Optional emotion / instruct hints for Route B & Route C expressive TTS */
    pub emotion: Option<String>,
    pub instruct: Option<String>,
    /** Optional reference audio path & transcript for local voice cloning (Route C) */
    pub ref_audio: Option<String>,
    pub ref_text: Option<String>,
    /** Optional JSON body template for custom-post with {{text}}, {{emotion}}, {{voice}}, {{ref_audio}}, {{ref_text}} */
    pub custom_body_template: Option<String>,
}

fn json_escape_inner(raw: &str) -> String {
    let quoted = serde_json::to_string(raw).unwrap_or_else(|_| format!("\"{}\"", raw));
    quoted[1..quoted.len().saturating_sub(1)].to_string()
}

fn render_custom_post_template(tpl: &str, req: &HttpTtsRequest, trimmed_text: &str) -> String {
    let emotion = req
        .emotion
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("neutral");
    let instruct = req
        .instruct
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(emotion);
    let voice = req.voice.as_deref().map(str::trim).unwrap_or("");
    let model = req.model.as_deref().map(str::trim).unwrap_or("");
    let ref_audio = req.ref_audio.as_deref().map(str::trim).unwrap_or("");
    let ref_text = req.ref_text.as_deref().map(str::trim).unwrap_or("");
    let speed = format!("{:.2}", req.speed.unwrap_or(1.0).clamp(0.5, 2.0));

    tpl.replace("{{text}}", &json_escape_inner(trimmed_text))
        .replace("{{emotion}}", &json_escape_inner(emotion))
        .replace("{{instruct}}", &json_escape_inner(instruct))
        .replace("{{voice}}", &json_escape_inner(voice))
        .replace("{{model}}", &json_escape_inner(model))
        .replace("{{ref_audio}}", &json_escape_inner(ref_audio))
        .replace("{{ref_text}}", &json_escape_inner(ref_text))
        .replace("{{speed}}", &speed)
}

fn render_custom_get_url(endpoint: &str, req: &HttpTtsRequest, trimmed_text: &str) -> String {
    let emotion = req
        .emotion
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("neutral");
    let instruct = req
        .instruct
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(emotion);
    let voice = req.voice.as_deref().map(str::trim).unwrap_or("");
    let model = req.model.as_deref().map(str::trim).unwrap_or("");
    let ref_audio = req.ref_audio.as_deref().map(str::trim).unwrap_or("");
    let ref_text = req.ref_text.as_deref().map(str::trim).unwrap_or("");
    let speed = format!("{:.2}", req.speed.unwrap_or(1.0).clamp(0.5, 2.0));

    let has_text_placeholder = endpoint.contains("{{text}}");
    let substituted = endpoint
        .replace("{{text}}", &urlencoding_encode(trimmed_text))
        .replace("{{emotion}}", &urlencoding_encode(emotion))
        .replace("{{instruct}}", &urlencoding_encode(instruct))
        .replace("{{voice}}", &urlencoding_encode(voice))
        .replace("{{model}}", &urlencoding_encode(model))
        .replace("{{ref_audio}}", &urlencoding_encode(ref_audio))
        .replace("{{ref_text}}", &urlencoding_encode(ref_text))
        .replace("{{speed}}", &urlencoding_encode(&speed));

    if has_text_placeholder {
        substituted
    } else if substituted.contains('?') {
        format!("{}&text={}", substituted, urlencoding_encode(trimmed_text))
    } else {
        format!("{}?text={}", substituted, urlencoding_encode(trimmed_text))
    }
}

fn normalize_openai_tts_endpoint(endpoint: &str) -> String {
    let trimmed = endpoint.trim().trim_end_matches('/');
    let lower = trimmed.to_ascii_lowercase();
    if lower.ends_with("/audio/speech")
        || lower.ends_with("/tts")
        || lower.ends_with("/t2a_v2")
        || lower.ends_with("/speech")
    {
        return trimmed.to_string();
    }
    if lower.ends_with("/v1") {
        return format!("{}/audio/speech", trimmed);
    }
    format!("{}/v1/audio/speech", trimmed)
}

#[tauri::command]
pub async fn synthesize_http_tts(req: HttpTtsRequest) -> Result<TtsAudioResult, String> {
    let trimmed = req.text.trim();
    if trimmed.is_empty() {
        return Err("待合成文本为空".to_string());
    }
    let endpoint = req.endpoint.trim();
    if endpoint.is_empty() {
        return Err("请先配置语音服务接口地址".to_string());
    }

    let client = http_client()?;

    let resp = match req.mode.as_str() {
        "custom-get" => {
            let final_url = render_custom_get_url(endpoint, &req, trimmed);
            let mut rb = client.get(&final_url);
            if let Some(key) = req.api_key.as_deref().map(str::trim).filter(|k| !k.is_empty()) {
                rb = rb.bearer_auth(key);
            }
            rb.send()
                .await
                .map_err(|e| format!("请求本地/自定义 TTS 失败: {}", e))?
        }
        "custom-post" => {
            let mut rb = client
                .post(endpoint)
                .header("Content-Type", "application/json");
            if let Some(key) = req.api_key.as_deref().map(str::trim).filter(|k| !k.is_empty()) {
                rb = rb.bearer_auth(key);
            }
            let body_json = if let Some(tpl) = req
                .custom_body_template
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
            {
                render_custom_post_template(tpl, &req, trimmed)
            } else {
                let mut obj = serde_json::json!({
                    "text": trimmed,
                    "text_lang": "zh",
                    "voice": req.voice.as_deref().unwrap_or(""),
                    "speed": req.speed.unwrap_or(1.0),
                });
                if let Some(map) = obj.as_object_mut() {
                    if let Some(emo) = req.emotion.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                        map.insert("emotion".to_string(), serde_json::json!(emo));
                    }
                    if let Some(ins) = req.instruct.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                        map.insert("instruct".to_string(), serde_json::json!(ins));
                    }
                    if let Some(ra) = req.ref_audio.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                        map.insert("ref_audio_path".to_string(), serde_json::json!(ra));
                    }
                    if let Some(rt) = req.ref_text.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                        map.insert("prompt_text".to_string(), serde_json::json!(rt));
                    }
                }
                obj.to_string()
            };
            rb.body(body_json)
                .send()
                .await
                .map_err(|e| format!("请求自定义 POST TTS 失败: {}", e))?
        }
        _ => {
            // Default: OpenAI-compatible POST /v1/audio/speech (OpenAI, SiliconFlow CosyVoice, Fish proxy, etc.)
            let final_url = normalize_openai_tts_endpoint(endpoint);
            let build_payload = |include_instruct: bool| {
                let mut payload = serde_json::json!({
                    "model": req.model.as_deref().filter(|s| !s.trim().is_empty()).unwrap_or("FunAudioLLM/CosyVoice2-0.5B"),
                    "input": trimmed,
                    "voice": req.voice.as_deref().filter(|s| !s.trim().is_empty()).unwrap_or("FunAudioLLM/CosyVoice2-0.5B:anna"),
                    "response_format": "mp3",
                    "speed": req.speed.unwrap_or(1.0),
                });
                if include_instruct {
                    if let Some(ins) = req.instruct.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
                        if let Some(map) = payload.as_object_mut() {
                            map.insert("instructions".to_string(), serde_json::json!(ins));
                        }
                    }
                }
                payload
            };

            let has_instruct = req
                .instruct
                .as_deref()
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .is_some();

            let mut rb = client.post(&final_url);
            if let Some(key) = req.api_key.as_deref().map(str::trim).filter(|k| !k.is_empty()) {
                rb = rb.bearer_auth(key);
            }
            let first_resp = rb
                .json(&build_payload(has_instruct))
                .send()
                .await
                .map_err(|e| format!("请求 OpenAI 兼容 TTS 失败: {}", e))?;

            if has_instruct
                && (first_resp.status() == reqwest::StatusCode::BAD_REQUEST
                    || first_resp.status() == reqwest::StatusCode::UNPROCESSABLE_ENTITY)
            {
                let mut retry_rb = client.post(&final_url);
                if let Some(key) = req.api_key.as_deref().map(str::trim).filter(|k| !k.is_empty()) {
                    retry_rb = retry_rb.bearer_auth(key);
                }
                retry_rb
                    .json(&build_payload(false))
                    .send()
                    .await
                    .map_err(|e| format!("请求 OpenAI 兼容 TTS 失败: {}", e))?
            } else {
                first_resp
            }
        }
    };

    let status = resp.status();
    let content_type = resp
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("audio/mpeg")
        .split(';')
        .next()
        .unwrap_or("audio/mpeg")
        .trim()
        .to_string();

    if !status.is_success() {
        let err_body = resp.text().await.unwrap_or_default();
        let preview: String = err_body.chars().take(180).collect();
        return Err(format!("TTS 接口返回 HTTP {}: {}", status.as_u16(), preview));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("读取音频响应失败: {}", e))?;
    if bytes.is_empty() {
        return Err("TTS 接口返回了空音频".to_string());
    }

    let mime_type = if content_type.starts_with("audio/") {
        content_type
    } else {
        "audio/mpeg".to_string()
    };

    Ok(TtsAudioResult {
        mime_type,
        audio_base64: B64.encode(&bytes),
    })
}

fn urlencoding_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 3);
    for b in input.as_bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*b as char);
            }
            _ => {
                use std::fmt::Write;
                let _ = write!(out, "%{:02X}", b);
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sec_ms_gec_v2_matches_python_golden_vector() {
        let token = generate_sec_ms_gec_v2(1765280000.0);
        assert_eq!(
            token,
            "717C44FD41F9D14C-EFB2666DD67F09144FFFFB2975426DF0055BED6E1451A997C324981F0A2851F8"
        );
    }

    #[test]
    fn formats_edge_short_voice_name() {
        assert_eq!(
            format_edge_voice("zh-CN-XiaoyiNeural"),
            "Microsoft Server Speech Text to Speech Voice (zh-CN, XiaoyiNeural)"
        );
        assert_eq!(
            format_edge_voice("zh-TW-HsiaoChenNeural"),
            "Microsoft Server Speech Text to Speech Voice (zh-TW, HsiaoChenNeural)"
        );
    }

    #[test]
    fn build_edge_ssml_escapes_attributes_and_text() {
        let ssml = build_edge_ssml(
            "A & B <test>",
            "zh-CN-Xiaoyi'Neural",
            "-4%'",
            "+0Hz<script>",
        );
        assert!(ssml.contains("Xiaoyi&apos;Neural"));
        assert!(ssml.contains("rate='-4%&apos;'"));
        assert!(ssml.contains("pitch='+0Hz&lt;script&gt;'"));
        assert!(ssml.contains("A &amp; B &lt;test&gt;"));
    }

    #[test]
    fn build_edge_ssml_with_style_wraps_express_as_and_skips_general() {
        let styled = build_edge_ssml_with_style(
            "窗外在下雨",
            "zh-CN-XiaoyiNeural",
            "-2%",
            "+0Hz",
            Some("gentle"),
            Some(1.15),
        );
        assert!(styled.contains("xmlns:mstts='https://www.w3.org/2001/mstts'"));
        assert!(styled.contains("<mstts:express-as style='gentle' styledegree='1.15'>"));
        assert!(styled.contains("</mstts:express-as></voice>"));

        let general = build_edge_ssml_with_style(
            "窗外在下雨",
            "zh-CN-XiaoyiNeural",
            "+0%",
            "+0Hz",
            Some("general"),
            Some(1.0),
        );
        assert!(!general.contains("mstts:express-as"));

        let escaped = build_edge_ssml_with_style(
            "测试",
            "zh-CN-XiaoxiaoNeural",
            "+0%",
            "-4Hz",
            Some("calm'&<x>"),
            Some(9.0),
        );
        assert!(escaped.contains("style='calm&apos;&amp;&lt;x&gt;'"));
        assert!(escaped.contains("styledegree='2.00'"));
    }

    #[test]
    fn renders_http_tts_placeholders_safely() {
        let req = HttpTtsRequest {
            mode: "custom-post".to_string(),
            endpoint: "http://127.0.0.1:9880/tts".to_string(),
            api_key: None,
            model: Some("cosyvoice2".to_string()),
            voice: Some("eri_v1".to_string()),
            text: "她说\"先歇会儿\"".to_string(),
            speed: Some(0.95),
            emotion: Some("calm".to_string()),
            instruct: Some("用冷静克制的语气".to_string()),
            ref_audio: Some("C:\\voices\\eri.wav".to_string()),
            ref_text: Some("参考台词".to_string()),
            custom_body_template: None,
        };
        let tpl = r#"{"text":"{{text}}","emotion":"{{emotion}}","voice":"{{voice}}","ref_audio":"{{ref_audio}}","ref_text":"{{ref_text}}"}"#;
        let rendered = render_custom_post_template(tpl, &req, &req.text);
        let parsed: serde_json::Value =
            serde_json::from_str(&rendered).expect("rendered template must remain valid JSON");
        assert_eq!(parsed["text"], "她说\"先歇会儿\"");
        assert_eq!(parsed["emotion"], "calm");
        assert_eq!(parsed["voice"], "eri_v1");
        assert_eq!(parsed["ref_audio"], "C:\\voices\\eri.wav");
        assert_eq!(parsed["ref_text"], "参考台词");

        let get_url = render_custom_get_url(
            "http://127.0.0.1:9880/tts?text={{text}}&emotion={{emotion}}&voice={{voice}}",
            &req,
            "hello world",
        );
        assert!(get_url.contains("text=hello%20world"));
        assert!(get_url.contains("emotion=calm"));
        assert!(get_url.contains("voice=eri_v1"));
    }

    #[tokio::test]
    #[ignore]
    async fn live_edge_tts_synthesizes_xiaoyi_mp3() {
        let res = synthesize_edge_tts(EdgeTtsRequest {
            text: "嗨，今天也在窗边开工吗？".to_string(),
            voice: "zh-CN-XiaoyiNeural".to_string(),
            rate: Some("-4%".to_string()),
            pitch: Some("+0Hz".to_string()),
            style: None,
            style_degree: None,
        })
        .await
        .expect("Edge Neural TTS live synthesis should succeed");
        let raw = B64.decode(&res.audio_base64).expect("valid base64");
        println!("Live Edge Neural MP3 bytes: {}", raw.len());
        assert!(raw.len() > 2000, "MP3 output too short: {} bytes", raw.len());
    }
}
