use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::OnceLock;
use std::time::Duration;

const DEFAULT_TIMEOUT_MS: u64 = 8_000;
const MIN_TIMEOUT_MS: u64 = 1_500;
const MAX_TIMEOUT_MS: u64 = 30_000;

static HTTP_CLIENT: OnceLock<Result<reqwest::Client, String>> = OnceLock::new();

fn http_client() -> Result<&'static reqwest::Client, String> {
    match HTTP_CLIENT.get_or_init(|| {
        reqwest::Client::builder()
            .timeout(Duration::from_millis(MAX_TIMEOUT_MS))
            .build()
            .map_err(|e| format!("初始化 AI HTTP 客户端失败: {}", e))
    }) {
        Ok(client) => Ok(client),
        Err(msg) => Err(msg.clone()),
    }
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiChatRequest {
    pub endpoint: String,
    pub api_key: Option<String>,
    pub model: String,
    pub messages: Vec<ChatMessage>,
    pub temperature: Option<f32>,
    pub max_tokens: Option<u32>,
    pub timeout_ms: Option<u64>,
    pub json_mode: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiChatResponse {
    pub content: String,
    pub model: Option<String>,
}

pub fn clamp_timeout_ms(raw: Option<u64>) -> u64 {
    raw.unwrap_or(DEFAULT_TIMEOUT_MS)
        .clamp(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS)
}

pub fn normalize_chat_endpoint(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("请先配置 AI 对话接口地址".to_string());
    }
    let lower = trimmed.to_ascii_lowercase();
    if !lower.starts_with("http://") && !lower.starts_with("https://") {
        return Err("AI 接口地址必须以 http:// 或 https:// 开头".to_string());
    }

    let without_trailing = trimmed.trim_end_matches('/');
    let lower_trimmed = without_trailing.to_ascii_lowercase();
    if lower_trimmed.ends_with("/chat/completions") {
        return Ok(without_trailing.to_string());
    }
    if lower_trimmed.ends_with("/v1") || lower_trimmed.ends_with("/v1beta") {
        return Ok(format!("{}/chat/completions", without_trailing));
    }

    let scheme_end = without_trailing
        .find("://")
        .map(|i| i + 3)
        .unwrap_or(0);
    let after_scheme = &without_trailing[scheme_end..];
    if !after_scheme.contains('/') {
        return Ok(format!("{}/v1/chat/completions", without_trailing));
    }

    Ok(without_trailing.to_string())
}

fn build_completion_payload(req: &AiChatRequest, include_json_format: bool) -> Value {
    let temp = req.temperature.unwrap_or(0.78).clamp(0.0, 2.0);
    let max_tokens = req.max_tokens.unwrap_or(220).clamp(32, 2048);
    let messages: Vec<Value> = req
        .messages
        .iter()
        .map(|m| {
            json!({
                "role": m.role,
                "content": m.content,
            })
        })
        .collect();

    let mut body = json!({
        "model": req.model.trim(),
        "messages": messages,
        "temperature": temp,
        "max_tokens": max_tokens,
        "stream": false,
    });

    if include_json_format {
        if let Some(map) = body.as_object_mut() {
            map.insert(
                "response_format".to_string(),
                json!({ "type": "json_object" }),
            );
        }
    }

    body
}

fn extract_completion_content(value: &Value) -> Result<(String, Option<String>), String> {
    let model = value
        .get("model")
        .and_then(|v| v.as_str())
        .map(|s| s.to_string());

    let choice = value
        .get("choices")
        .and_then(|c| c.as_array())
        .and_then(|arr| arr.first())
        .ok_or_else(|| "AI 响应中缺少 choices 字段".to_string())?;

    let msg_content = choice
        .get("message")
        .and_then(|m| m.get("content"));

    let extracted = match msg_content {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Array(parts)) => parts
            .iter()
            .filter_map(|part| {
                part.get("text")
                    .and_then(|t| t.as_str())
                    .or_else(|| part.as_str())
            })
            .collect::<Vec<_>>()
            .join(""),
        _ => choice
            .get("text")
            .and_then(|t| t.as_str())
            .unwrap_or("")
            .to_string(),
    };

    let trimmed = extracted.trim().to_string();
    if trimmed.is_empty() {
        return Err("AI 返回了空白内容".to_string());
    }

    Ok((trimmed, model))
}

async fn send_chat_request(
    client: &reqwest::Client,
    url: &str,
    api_key: Option<&str>,
    payload: &Value,
    timeout_ms: u64,
) -> Result<(reqwest::StatusCode, String), String> {
    let mut rb = client
        .post(url)
        .timeout(Duration::from_millis(timeout_ms))
        .header("Content-Type", "application/json")
        .json(payload);

    if let Some(key) = api_key.map(str::trim).filter(|k| !k.is_empty()) {
        rb = rb.bearer_auth(key);
    }

    let resp = rb.send().await.map_err(|e| {
        if e.is_timeout() {
            format!("AI 请求超时（>{}ms）", timeout_ms)
        } else {
            format!("请求 AI 对话接口失败: {}", e)
        }
    })?;

    let status = resp.status();
    let body = resp
        .text()
        .await
        .map_err(|e| format!("读取 AI 响应失败: {}", e))?;

    Ok((status, body))
}

#[tauri::command]
pub async fn chat_completion_proxy(req: AiChatRequest) -> Result<AiChatResponse, String> {
    let url = normalize_chat_endpoint(&req.endpoint)?;
    if req.model.trim().is_empty() {
        return Err("请先配置 AI 模型名称".to_string());
    }
    if req.messages.is_empty() {
        return Err("AI 对话消息不能为空".to_string());
    }

    let timeout_ms = clamp_timeout_ms(req.timeout_ms);
    let want_json_mode = req.json_mode.unwrap_or(false);
    let client = http_client()?;

    let payload = build_completion_payload(&req, want_json_mode);
    let (mut status, mut raw_body) = send_chat_request(
        client,
        &url,
        req.api_key.as_deref(),
        &payload,
        timeout_ms,
    )
    .await?;

    // Automatic fallback retry without response_format if provider rejects JSON mode with HTTP 400
    if want_json_mode && status == reqwest::StatusCode::BAD_REQUEST {
        let fallback_payload = build_completion_payload(&req, false);
        let (retry_status, retry_body) = send_chat_request(
            client,
            &url,
            req.api_key.as_deref(),
            &fallback_payload,
            timeout_ms,
        )
        .await?;
        status = retry_status;
        raw_body = retry_body;
    }

    if !status.is_success() {
        let preview: String = raw_body.chars().take(220).collect();
        return Err(format!("AI 接口返回 HTTP {}: {}", status.as_u16(), preview));
    }

    let parsed: Value = serde_json::from_str(&raw_body)
        .map_err(|e| format!("解析 AI 响应 JSON 失败: {}", e))?;

    let (content, model) = extract_completion_content(&parsed)?;
    Ok(AiChatResponse {
        content,
        model: model.or_else(|| Some(req.model.trim().to_string())),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_openai_compatible_endpoints() {
        assert_eq!(
            normalize_chat_endpoint("https://api.siliconflow.cn").unwrap(),
            "https://api.siliconflow.cn/v1/chat/completions"
        );
        assert_eq!(
            normalize_chat_endpoint("https://api.siliconflow.cn/v1/").unwrap(),
            "https://api.siliconflow.cn/v1/chat/completions"
        );
        assert_eq!(
            normalize_chat_endpoint("http://127.0.0.1:11434").unwrap(),
            "http://127.0.0.1:11434/v1/chat/completions"
        );
        assert_eq!(
            normalize_chat_endpoint("https://openrouter.ai/api/v1").unwrap(),
            "https://openrouter.ai/api/v1/chat/completions"
        );
        assert_eq!(
            normalize_chat_endpoint("https://api.openai.com/v1/chat/completions").unwrap(),
            "https://api.openai.com/v1/chat/completions"
        );
        assert_eq!(
            normalize_chat_endpoint("https://custom.proxy.dev/llm/gateway").unwrap(),
            "https://custom.proxy.dev/llm/gateway"
        );
        assert!(normalize_chat_endpoint("").is_err());
        assert!(normalize_chat_endpoint("ftp://bad-scheme").is_err());
    }

    #[test]
    fn clamps_timeout_within_safe_bounds() {
        assert_eq!(clamp_timeout_ms(None), 8_000);
        assert_eq!(clamp_timeout_ms(Some(500)), 1_500);
        assert_eq!(clamp_timeout_ms(Some(9_500)), 9_500);
        assert_eq!(clamp_timeout_ms(Some(99_000)), 30_000);
    }

    #[test]
    fn builds_payload_with_and_without_json_mode() {
        let req = AiChatRequest {
            endpoint: "https://api.openai.com/v1".to_string(),
            api_key: None,
            model: "gpt-4o-mini".to_string(),
            messages: vec![ChatMessage {
                role: "user".to_string(),
                content: "你好".to_string(),
            }],
            temperature: Some(0.7),
            max_tokens: Some(180),
            timeout_ms: Some(6000),
            json_mode: Some(true),
        };
        let with_json = build_completion_payload(&req, true);
        assert_eq!(with_json["response_format"]["type"], "json_object");
        assert_eq!(with_json["stream"], false);

        let without_json = build_completion_payload(&req, false);
        assert!(without_json.get("response_format").is_none());
    }

    #[test]
    fn extracts_string_and_content_parts_responses() {
        let std_resp = json!({
            "model": "qwen2.5",
            "choices": [{ "message": { "content": "  {\"text\":\"窗外在下雨\"}  " } }]
        });
        let (content, model) = extract_completion_content(&std_resp).unwrap();
        assert_eq!(content, "{\"text\":\"窗外在下雨\"}");
        assert_eq!(model.as_deref(), Some("qwen2.5"));

        let parts_resp = json!({
            "choices": [{
                "message": {
                    "content": [
                        { "type": "text", "text": "{\"text\":" },
                        { "type": "text", "text": "\"先歇会儿\"}" }
                    ]
                }
            }]
        });
        let (parts_content, _) = extract_completion_content(&parts_resp).unwrap();
        assert_eq!(parts_content, "{\"text\":\"先歇会儿\"}");

        let empty_resp = json!({ "choices": [{ "message": { "content": "   " } }] });
        assert!(extract_completion_content(&empty_resp).is_err());
    }
}
