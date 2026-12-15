use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use std::time::Duration;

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

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TtsAudioResult {
    pub mime_type: String,
    pub audio_base64: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HttpTtsRequest {
    /// `'openai' | 'custom-get' | 'custom-post'`
    pub mode: String,
    pub endpoint: String,
    pub api_key: Option<String>,
    pub model: Option<String>,
    pub voice: Option<String>,
    pub text: String,
    pub speed: Option<f32>,
    /// Optional emotion / instruct hints for cloud & local expressive TTS
    pub emotion: Option<String>,
    pub instruct: Option<String>,
    /// Optional reference audio path & transcript for local voice cloning
    pub ref_audio: Option<String>,
    pub ref_text: Option<String>,
    /// Optional JSON body template for custom-post with {{text}}, {{emotion}}, {{voice}}, {{ref_audio}}, {{ref_text}}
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
    fn normalizes_openai_tts_endpoints() {
        assert_eq!(
            normalize_openai_tts_endpoint("https://api.siliconflow.cn/v1/audio/speech"),
            "https://api.siliconflow.cn/v1/audio/speech"
        );
        assert_eq!(
            normalize_openai_tts_endpoint("https://api.siliconflow.cn/v1/"),
            "https://api.siliconflow.cn/v1/audio/speech"
        );
        assert_eq!(
            normalize_openai_tts_endpoint("https://api.openai.com"),
            "https://api.openai.com/v1/audio/speech"
        );
        assert_eq!(
            normalize_openai_tts_endpoint("http://127.0.0.1:9880/tts"),
            "http://127.0.0.1:9880/tts"
        );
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
}
