import { invoke } from '@tauri-apps/api/core';
import {
  getEffectiveCharacterCard,
  VALID_VOICE_EMOTIONS,
} from '../config/characterCards';
import type {
  AiDialogueSettings,
  BuiltinBackgroundId,
  CharacterCardSpec,
  CompanionPackId,
  SpaceTheme,
  VoiceEmotion,
} from '../types';
import { isDesktopRuntime } from '../utils/desktopWindow';
import type { RigExpressionId, RigMotionType } from './companionRigTypes';

export type AiDialogueTrigger =
  | 'chat'
  | 'break'
  | 'focus-start'
  | 'focus-complete'
  | 'todo-done'
  | 'prop-click'
  | 'schedule';

export interface AiHistoryTurn {
  user: string;
  assistant: string;
  trigger: AiDialogueTrigger;
  timestamp: number;
}

export interface AiDialogueContext {
  packId: CompanionPackId;
  trigger: AiDialogueTrigger;
  localHour?: number;
  theme?: SpaceTheme;
  sceneId?: BuiltinBackgroundId;
  weatherLabel?: string | null;
  activeTodoTitle?: string | null;
  recentFocusMinutes?: number;
  todayPomodoros?: number;
  bondLevel?: number;
  propLabel?: string | null;
  propStateLabel?: string | null;
  scheduleTitle?: string | null;
  userMessage?: string | null;
  recentHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface AiDialogueOutput {
  text: string;
  expression: RigExpressionId;
  motion: RigMotionType;
  voiceEmotion: VoiceEmotion;
  tag?: string;
}

export type AiDialogueResult =
  | {
      ok: true;
      dialogue: AiDialogueOutput;
      model?: string;
      latencyMs: number;
    }
  | {
      ok: false;
      fallbackReason: string;
      latencyMs: number;
    };

export interface AiDialogueGenerateOptions {
  /** Bypass settings.enabled check (e.g. live connection test button in Settings) */
  force?: boolean;
  /** Whether to push this exchange into the rolling per-pack conversation history (default true) */
  recordHistory?: boolean;
}

interface ProxyChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface ProxyChatRequest {
  endpoint: string;
  apiKey?: string;
  model: string;
  messages: ProxyChatMessage[];
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  jsonMode: boolean;
}

interface ProxyChatResponse {
  content: string;
  model?: string;
}

export const MAX_HISTORY_TURNS = 6;
const MAX_DIALOGUE_TEXT_LENGTH = 110;
const MIN_DIALOGUE_TEXT_LENGTH = 2;

const VALID_RIG_EXPRESSIONS = new Set<RigExpressionId>([
  'calm',
  'happy',
  'sleepy',
  'surprised',
  'blush',
  'cool',
  'think',
  'smirk',
]);

const VALID_RIG_MOTIONS = new Set<RigMotionType>([
  'nod',
  'tilt',
  'hop',
  'breeze',
  'subtle_nod',
  'glance_away',
  'adjust_glasses',
]);

const TRIGGER_LABELS: Record<AiDialogueTrigger, string> = {
  chat: '用户轻点你打招呼，想随口闲聊一两句',
  break: '一轮专注刚结束，进入番茄钟小憩阶段',
  'focus-start': '用户刚刚开启新一轮专注计时',
  'focus-complete': '用户顺利完成了一整轮专注目标',
  'todo-done': '用户刚刚勾选完成了一项待办任务',
  'prop-click': '用户点击互动了你书桌上的小物',
  schedule: '到了用户设定的日程提醒时刻',
};

const SCENE_LABELS: Partial<Record<BuiltinBackgroundId, string>> = {
  none: '极简纯色空间',
  'misty-hills': '晨雾山坡',
  'window-rain': '细雨窗台',
  'bamboo-courtyard': '青竹小院',
  'starlit-horizon': '星野地平线',
  'sakura-dusk': '樱吹暮色',
  'hearth-cabin': '冬夜暖炉木屋',
  'urban-neon-rain': '雨夜高架霓虹',
  'cinema-dusk-rooftop': '天台暮色银幕',
  'dawn-metro-bay': '海湾清晨轻轨',
  'midnight-snow-tower': '雪夜都会塔灯',
  'summer-fireworks-town': '夏夜烟火小镇',
  'autumn-maple-rain': '秋枫微雨',
  'blue-hour-harbor': '蓝调海港',
  'midnight-film-skyline': '午夜胶片天际线',
  'dawn-cloud-sea': '破晓云海',
};

const THEME_LABELS: Record<SpaceTheme, string> = {
  paper: '暖纸晨光',
  sage: '青岚静谧',
  dusk: '琥珀暮色',
  night: '深夜台灯',
};

function describeTimeOfDay(hour?: number): string {
  if (typeof hour !== 'number' || !Number.isFinite(hour)) return '当前时段';
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  if (normalized >= 5 && normalized < 9) return `清晨 ${normalized} 点`;
  if (normalized >= 9 && normalized < 12) return `上午 ${normalized} 点`;
  if (normalized >= 12 && normalized < 14) return `午间 ${normalized} 点`;
  if (normalized >= 14 && normalized < 18) return `午后 ${normalized} 点`;
  if (normalized >= 18 && normalized < 22) return `傍晚/晚间 ${normalized} 点`;
  return `深夜 ${normalized} 点`;
}

export function buildCharacterSystemPrompt(card: CharacterCardSpec): string {
  const styles = card.speakingStyle.map((s) => `- ${s}`).join('\n');
  const taboos = card.taboos.map((t) => `- ${t}`).join('\n');
  const samples = card.sampleDialogues
    .slice(0, 4)
    .map((d) => `- 情境「${d.situation}」→ ${d.reply}`)
    .join('\n');

  const allowedExprs = card.allowedExpressions.join(', ');
  const allowedMotions = card.allowedMotions.join(', ');
  const allowedEmotions = VALID_VOICE_EMOTIONS.join(', ');

  return [
    `【角色身份】${card.name}（${card.archetype}）`,
    card.systemPrompt,
    '',
    '【表达风格】',
    styles,
    '',
    '【严格禁忌】',
    taboos,
    '',
    '【语感参考示例】',
    samples,
    '',
    '【输出协议（必须严格遵守）】',
    '只输出一个合法 JSON 对象，不要包含任何 Markdown 代码块以外的解释文本，字段如下：',
    '{',
    '  "text": "1~2句自然口语化中文回复（16~60字，不要引号包裹、不要括号动作、不要换行）",',
    `  "expression": "必须严格从以下集合选一：[${allowedExprs}]",`,
    `  "motion": "必须严格从以下集合选一：[${allowedMotions}]",`,
    `  "voiceEmotion": "必须严格从以下集合选一：[${allowedEmotions}]，默认 ${card.defaultVoiceEmotion}",`,
    '  "tag": "可选 2~5 字简短场景小标签（如 雨夜随聊 / 中场小憩）"',
    '}',
  ].join('\n');
}

export function buildContextUserPrompt(
  ctx: AiDialogueContext,
  card: CharacterCardSpec,
): string {
  const lines: string[] = [
    `触发事件：${TRIGGER_LABELS[ctx.trigger] ?? ctx.trigger}`,
    `本地时间：${describeTimeOfDay(ctx.localHour)}`,
  ];

  if (ctx.theme) {
    lines.push(`空间色调：${THEME_LABELS[ctx.theme] ?? ctx.theme}`);
  }
  if (ctx.sceneId) {
    lines.push(`窗外风景：${SCENE_LABELS[ctx.sceneId] ?? ctx.sceneId}`);
  }
  if (ctx.weatherLabel && ctx.weatherLabel.trim()) {
    lines.push(`实时天气：${ctx.weatherLabel.trim()}`);
  }
  if (ctx.activeTodoTitle && ctx.activeTodoTitle.trim()) {
    lines.push(`当前专注待办：「${ctx.activeTodoTitle.trim()}」`);
  }
  if (typeof ctx.recentFocusMinutes === 'number' && ctx.recentFocusMinutes > 0) {
    lines.push(`刚刚/近期专注时长：${Math.round(ctx.recentFocusMinutes)} 分钟`);
  }
  if (typeof ctx.todayPomodoros === 'number' && ctx.todayPomodoros > 0) {
    lines.push(`今日已完成番茄轮次：${Math.round(ctx.todayPomodoros)} 轮`);
  }
  if (typeof ctx.bondLevel === 'number' && ctx.bondLevel > 0) {
    lines.push(`彼此陪伴羁绊等级：Lv.${Math.round(ctx.bondLevel)}`);
  }
  if (ctx.propLabel && ctx.propLabel.trim()) {
    const stateSuffix = ctx.propStateLabel ? `（状态切换为：${ctx.propStateLabel}）` : '';
    lines.push(`互动桌面物件：${ctx.propLabel.trim()}${stateSuffix}`);
  }
  if (ctx.scheduleTitle && ctx.scheduleTitle.trim()) {
    lines.push(`日程提醒内容：「${ctx.scheduleTitle.trim()}」`);
  }
  if (ctx.userMessage && ctx.userMessage.trim()) {
    lines.push(`用户对你说话：「${ctx.userMessage.trim()}」`);
  }

  lines.push(`请以「${card.name}」的口吻，结合上述现场氛围返回严格符合协议的 JSON。`);
  return lines.join('\n');
}

export function extractJsonObject(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Strip ```json ... ``` or ``` ... ``` fences gracefully
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fenceMatch?.[1] ?? trimmed).trim();

  const firstBrace = candidate.indexOf('{');
  if (firstBrace === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = firstBrace; i < candidate.length; i += 1) {
    const ch = candidate[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return candidate.slice(firstBrace, i + 1);
      }
    }
  }

  const lastBrace = candidate.lastIndexOf('}');
  if (lastBrace > firstBrace) {
    return candidate.slice(firstBrace, lastBrace + 1);
  }
  return null;
}

function sanitizeDialogueText(raw: string): string | null {
  let text = raw
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip wrapping balanced quotes occasionally added by LLMs
  if (
    (text.startsWith('“') && text.endsWith('”')) ||
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith('「') && text.endsWith('」'))
  ) {
    text = text.slice(1, -1).trim();
  }

  // Reject empty, pure punctuation, raw code/JSON garbage, or obvious meta refusals
  if (text.length < MIN_DIALOGUE_TEXT_LENGTH) return null;
  if (!/[\p{L}\p{N}]/u.test(text)) return null;
  if (/^\s*[{[]/.test(text) || text.includes('```')) return null;
  if (/(?:作为一个?\s*(?:AI|人工智能|语言模型)|As an AI language model)/i.test(text)) {
    return null;
  }

  if (text.length > MAX_DIALOGUE_TEXT_LENGTH) {
    const slice = text.slice(0, MAX_DIALOGUE_TEXT_LENGTH);
    const lastStop = Math.max(
      slice.lastIndexOf('。'),
      slice.lastIndexOf('！'),
      slice.lastIndexOf('？'),
      slice.lastIndexOf('…'),
      slice.lastIndexOf('，'),
    );
    text =
      lastStop >= 24
        ? slice.slice(0, lastStop + 1).trim()
        : `${slice.slice(0, MAX_DIALOGUE_TEXT_LENGTH - 1).trim()}…`;
  }

  return text;
}

function clampExpression(raw: unknown, card: CharacterCardSpec): RigExpressionId {
  const allowed = card.allowedExpressions.filter((e): e is RigExpressionId =>
    VALID_RIG_EXPRESSIONS.has(e as RigExpressionId),
  );
  const fallback: RigExpressionId = allowed[0] ?? 'calm';
  if (typeof raw !== 'string') return fallback;
  const normalized = raw.trim().toLowerCase() as RigExpressionId;
  return allowed.includes(normalized) ? normalized : fallback;
}

function clampMotion(raw: unknown, card: CharacterCardSpec): RigMotionType {
  const allowed = card.allowedMotions.filter((m): m is RigMotionType =>
    VALID_RIG_MOTIONS.has(m as RigMotionType),
  );
  const fallback: RigMotionType = allowed[0] ?? 'nod';
  if (typeof raw !== 'string') return fallback;
  const normalized = raw.trim().toLowerCase() as RigMotionType;
  return allowed.includes(normalized) ? normalized : fallback;
}

function clampVoiceEmotion(raw: unknown, card: CharacterCardSpec): VoiceEmotion {
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase() as VoiceEmotion;
    if ((VALID_VOICE_EMOTIONS as readonly string[]).includes(normalized)) {
      return normalized;
    }
  }
  return card.defaultVoiceEmotion;
}

export function parseAiDialogueResponse(
  rawContent: string,
  card: CharacterCardSpec,
): { ok: true; dialogue: AiDialogueOutput } | { ok: false; fallbackReason: string } {
  const jsonStr = extractJsonObject(rawContent);
  if (!jsonStr) {
    return { ok: false, fallbackReason: 'AI 响应未包含有效 JSON 对象' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    return { ok: false, fallbackReason: 'AI 返回的 JSON 语法无法解析' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, fallbackReason: 'AI 返回的 JSON 根节点不是对象' };
  }

  const obj = parsed as Record<string, unknown>;
  const rawText = typeof obj.text === 'string' ? obj.text : '';
  const cleanedText = sanitizeDialogueText(rawText);
  if (!cleanedText) {
    return { ok: false, fallbackReason: 'AI 返回台词为空或不符合角色规范' };
  }

  const expression = clampExpression(obj.expression, card);
  const motion = clampMotion(obj.motion, card);
  const voiceEmotion = clampVoiceEmotion(obj.voiceEmotion, card);

  const rawTag = typeof obj.tag === 'string' ? obj.tag.trim() : '';
  const tag = rawTag.length > 0 ? rawTag.slice(0, 8) : undefined;

  return {
    ok: true,
    dialogue: {
      text: cleanedText,
      expression,
      motion,
      voiceEmotion,
      ...(tag ? { tag } : {}),
    },
  };
}

async function requestChatCompletion(req: ProxyChatRequest): Promise<ProxyChatResponse> {
  if (isDesktopRuntime()) {
    return invoke<ProxyChatResponse>('chat_completion_proxy', { req });
  }

  const controller = new AbortController();
  const clientTimeout = Math.min(35_000, Math.max(2_000, req.timeoutMs + 1_500));
  const timer = setTimeout(() => controller.abort(), clientTimeout);

  try {
    const res = await fetch('/__ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: controller.signal,
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || `本地 AI 代理不可用 (HTTP ${res.status})`);
    }
    return (await res.json()) as ProxyChatResponse;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`AI 请求超时（>${req.timeoutMs}ms）`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export class AiDialogueEngine {
  private historyByPack = new Map<string, AiHistoryTurn[]>();

  getHistory(packId: CompanionPackId | string): AiHistoryTurn[] {
    return (this.historyByPack.get(packId) ?? []).map((t) => ({ ...t }));
  }

  clearHistory(packId?: CompanionPackId | string): void {
    if (packId) {
      this.historyByPack.delete(packId);
    } else {
      this.historyByPack.clear();
    }
  }

  private appendHistory(packId: string, turn: AiHistoryTurn): void {
    const list = this.historyByPack.get(packId) ?? [];
    list.push(turn);
    if (list.length > MAX_HISTORY_TURNS) {
      list.splice(0, list.length - MAX_HISTORY_TURNS);
    }
    this.historyByPack.set(packId, list);
  }

  async generateDialogue(
    ctx: AiDialogueContext,
    settings?: AiDialogueSettings | null,
    options: AiDialogueGenerateOptions = {},
  ): Promise<AiDialogueResult> {
    const startedAt = Date.now();
    const elapsed = () => Math.max(0, Date.now() - startedAt);

    if (!settings) {
      return { ok: false, fallbackReason: '尚未配置 AI 对话设置', latencyMs: elapsed() };
    }
    if (!options.force && !settings.enabled) {
      return { ok: false, fallbackReason: 'AI 动态对话未开启', latencyMs: elapsed() };
    }

    const endpoint = settings.endpoint.trim();
    const model = settings.model.trim();
    if (!endpoint) {
      return { ok: false, fallbackReason: '请先填写 AI 接口地址', latencyMs: elapsed() };
    }
    if (!model) {
      return { ok: false, fallbackReason: '请先填写 AI 模型名称', latencyMs: elapsed() };
    }

    const packId = ctx.packId || 'xiaoyu';
    const card = getEffectiveCharacterCard(packId, settings.customCardOverrides);
    const systemPrompt = buildCharacterSystemPrompt(card);
    const userPrompt = buildContextUserPrompt(ctx, card);

    const messages: ProxyChatMessage[] = [{ role: 'system', content: systemPrompt }];

    if (Array.isArray(ctx.recentHistory) && ctx.recentHistory.length > 0) {
      for (const item of ctx.recentHistory.slice(-(MAX_HISTORY_TURNS * 2))) {
        const content = item.content.trim();
        if (!content) continue;
        messages.push({ role: item.role, content });
      }
    } else {
      const stored = this.historyByPack.get(packId) ?? [];
      for (const turn of stored.slice(-MAX_HISTORY_TURNS)) {
        messages.push({ role: 'user', content: turn.user });
        messages.push({ role: 'assistant', content: turn.assistant });
      }
    }

    messages.push({ role: 'user', content: userPrompt });

    const timeoutMs = Math.min(
      30_000,
      Math.max(1_500, Number.isFinite(settings.timeoutMs) ? Math.round(settings.timeoutMs) : 8_000),
    );
    const temperature = Math.min(
      2,
      Math.max(0, Number.isFinite(settings.temperature) ? settings.temperature : 0.78),
    );
    const maxTokens = Math.min(
      2048,
      Math.max(32, Number.isFinite(settings.maxTokens) ? Math.round(settings.maxTokens) : 220),
    );

    try {
      const response = await requestChatCompletion({
        endpoint,
        apiKey: settings.apiKey.trim() || undefined,
        model,
        messages,
        temperature,
        maxTokens,
        timeoutMs,
        jsonMode: true,
      });

      const parsed = parseAiDialogueResponse(response.content, card);
      if (!parsed.ok) {
        return { ok: false, fallbackReason: parsed.fallbackReason, latencyMs: elapsed() };
      }

      if (options.recordHistory !== false) {
        this.appendHistory(packId, {
          user: ctx.userMessage?.trim() || `[${ctx.trigger}] ${ctx.activeTodoTitle || ctx.propLabel || ctx.sceneId || '日常'}`,
          assistant: JSON.stringify(parsed.dialogue),
          trigger: ctx.trigger,
          timestamp: Date.now(),
        });
      }

      return {
        ok: true,
        dialogue: parsed.dialogue,
        model: response.model || model,
        latencyMs: elapsed(),
      };
    } catch (err) {
      return {
        ok: false,
        fallbackReason: err instanceof Error ? err.message : 'AI 对话生成失败',
        latencyMs: elapsed(),
      };
    }
  }
}

export const aiDialogueEngine = new AiDialogueEngine();
