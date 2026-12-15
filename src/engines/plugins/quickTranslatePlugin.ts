import type { AiDialogueSettings } from '../../types';
import type { ChillSpacePlugin } from '../../types/plugin';
import { extractJsonObject } from '../../utils/jsonExtract';
import { pluginHost } from '../pluginHost';

export type TranslateTargetLang = 'auto' | 'zh' | 'en' | 'ja';

export interface StudyTranslationResult {
  ok: true;
  sourceText: string;
  detectedLang: string;
  translation: string;
  reading?: string;
  nuances: string[];
  example?: string;
  model?: string;
  latencyMs: number;
}

export interface StudyTranslationError {
  ok: false;
  error: string;
  needsAiConfig?: boolean;
  retryable?: boolean;
  latencyMs: number;
}

export type StudyTranslationResponse = StudyTranslationResult | StudyTranslationError;

export const QUICK_TRANSLATE_PLUGIN_ID = 'builtin.quick-translate';

const TARGET_LANG_DIRECTIVES: Record<TranslateTargetLang, string> = {
  auto: '若原文为中文则译为自然地道英文；若原文为英文、日文或其他外语则译为准确流畅中文。',
  zh: '将原文翻译为准确、自然、适合学习理解的简体中文。',
  en: '将原文翻译为自然、地道、现代书面/口语恰当的英文。',
  ja: '将原文翻译为自然、地道的日文（必要时在 reading 中给出假名或罗马音读音）。',
};

const MAX_INPUT_CHARS = 800;

export function parseStudyTranslationJson(
  rawContent: string,
  sourceText: string,
): Omit<StudyTranslationResult, 'ok' | 'latencyMs' | 'model'> | null {
  const jsonStr = extractJsonObject(rawContent);
  if (!jsonStr) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  const translation = typeof obj.translation === 'string' ? obj.translation.trim() : '';
  if (!translation) return null;

  const detectedLang =
    typeof obj.detectedLang === 'string' && obj.detectedLang.trim()
      ? obj.detectedLang.trim().slice(0, 24)
      : '自动识别';
  const reading =
    typeof obj.reading === 'string' && obj.reading.trim()
      ? obj.reading.trim().slice(0, 140)
      : undefined;
  const nuances = Array.isArray(obj.nuances)
    ? obj.nuances
        .map((n) => (typeof n === 'string' ? n.trim() : ''))
        .filter((n) => n.length > 0)
        .slice(0, 4)
    : [];
  const example =
    typeof obj.example === 'string' && obj.example.trim()
      ? obj.example.trim().slice(0, 220)
      : undefined;

  return {
    sourceText,
    detectedLang,
    translation,
    ...(reading ? { reading } : {}),
    nuances,
    ...(example ? { example } : {}),
  };
}

export async function translateStudyText(
  rawInput: string,
  targetLang: TranslateTargetLang,
  aiSettings?: AiDialogueSettings | null,
): Promise<StudyTranslationResponse> {
  const startedAt = Date.now();
  const elapsed = () => Math.max(0, Date.now() - startedAt);
  const sourceText = rawInput.trim().slice(0, MAX_INPUT_CHARS);

  if (!sourceText) {
    return { ok: false, error: '请输入或粘贴需要翻译的词句', latencyMs: elapsed() };
  }

  const endpoint = aiSettings?.endpoint?.trim() ?? '';
  const model = aiSettings?.model?.trim() ?? '';
  const apiKey = aiSettings?.apiKey?.trim() ?? '';
  if (!endpoint || !model) {
    return {
      ok: false,
      needsAiConfig: true,
      retryable: false,
      error: '请先在「空间设置 → AI 角色卡动态对话」中配置中转站或模型接口地址与 Key',
      latencyMs: elapsed(),
    };
  }

  const { classifyAiRequestError, isLocalLlmEndpoint, requestRawChatCompletion } = await import(
    '../aiDialogueEngine'
  );
  if (!apiKey && !isLocalLlmEndpoint(endpoint)) {
    return {
      ok: false,
      needsAiConfig: true,
      retryable: false,
      error:
        '尚未填写 AI API Key：请先在「空间设置 → AI 对话」中填写中转站/模型 Key（或改用免 Key 的本机 Ollama 地址）',
      latencyMs: elapsed(),
    };
  }

  const systemPrompt = [
    '你是专注学习场景下的极简词句翻译助手。',
    TARGET_LANG_DIRECTIVES[targetLang],
    '只输出严格合法的 JSON 对象，不要附加额外解释：',
    '{',
    '  "detectedLang": "源语言简称（如 英文 / 日文 / 中文）",',
    '  "translation": "准确自然的译文",',
    '  "reading": "可选：单词音标、日文假名读音或简短发音提示，不需要可省略",',
    '  "nuances": ["可选：1~3 条极简词义拆解/语境用法要点，每条不超过 30 字"],',
    '  "example": "可选：若是单个词或短语，给一句简短双语例句"',
    '}',
  ].join('\n');

  const timeoutMs = Math.min(
    25_000,
    Math.max(4_000, Number.isFinite(aiSettings?.timeoutMs) ? Math.round(aiSettings!.timeoutMs) : 12_000),
  );

  try {
    const resp = await requestRawChatCompletion({
      endpoint,
      apiKey: apiKey || undefined,
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: sourceText },
      ],
      temperature: 0.25,
      maxTokens: 420,
      timeoutMs,
      jsonMode: true,
    });

    const parsed = parseStudyTranslationJson(resp.content, sourceText);
    if (parsed) {
      return {
        ok: true,
        ...parsed,
        model: resp.model || model,
        latencyMs: elapsed(),
      };
    }

    // Graceful plain-text fallback when a lightweight model skips JSON wrapping
    const plain = resp.content.trim().replace(/^```[\s\S]*?\n|```$/g, '').trim();
    if (plain) {
      return {
        ok: true,
        sourceText,
        detectedLang: '自动识别',
        translation: plain,
        nuances: [],
        model: resp.model || model,
        latencyMs: elapsed(),
      };
    }

    return { ok: false, error: '翻译返回为空，请重试', retryable: true, latencyMs: elapsed() };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '翻译请求失败，请检查接口与网络';
    const classified = classifyAiRequestError(rawMsg);
    return {
      ok: false,
      error: classified.message,
      needsAiConfig: classified.needsAiConfig,
      retryable: classified.retryable,
      latencyMs: elapsed(),
    };
  }
}

export function formatTranslationMemoNote(result: StudyTranslationResult): string {
  const parts = [`[译词] ${result.sourceText}`, `→ ${result.translation}`];
  if (result.reading) parts.push(`读音：${result.reading}`);
  if (result.nuances.length > 0) {
    parts.push(`要点：${result.nuances.join('；')}`);
  }
  if (result.example) parts.push(`例句：${result.example}`);
  return parts.join('\n');
}

export function createQuickTranslatePlugin(onOpen: () => void): ChillSpacePlugin {
  return {
    id: QUICK_TRANSLATE_PLUGIN_ID,
    name: '窗边译词卡片',
    version: '1.0.0',
    description: '基于 PluginHost 的轻量专注翻译与生词便签卡片（快捷键 Alt+D）',
    setup(host) {
      const disposeWidget = host.actions.registerWidget({
        id: 'quick-translate-hud',
        slot: 'hud-extra',
        label: '窗边译词 (Alt+D)',
        description: '语境翻译并一键存入便签/待办',
        onActivate: onOpen,
      });
      return () => {
        disposeWidget();
      };
    },
  };
}

export function registerQuickTranslatePlugin(onOpen: () => void): () => void {
  const plugin = createQuickTranslatePlugin(onOpen);
  pluginHost.register(plugin);
  return () => {
    pluginHost.unregister(QUICK_TRANSLATE_PLUGIN_ID);
  };
}
