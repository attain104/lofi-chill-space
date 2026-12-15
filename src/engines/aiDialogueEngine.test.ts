import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AI_LLM_PRESETS,
  AI_RECOMMENDED_ROLEPLAY_MODELS,
  CHARACTER_CARD_STYLE_PRESETS,
  ERI_CHARACTER_CARD,
  exportCharacterCardJson,
  getEffectiveCharacterCard,
  parseCharacterCardJson,
  XIAOYU_CHARACTER_CARD,
} from '../config/characterCards';
import type { AiDialogueSettings } from '../types';

const invokeMock = vi.hoisted(() => vi.fn());
const isDesktopMock = vi.hoisted(() => vi.fn(() => false));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: invokeMock,
}));

vi.mock('../utils/desktopWindow', () => ({
  isDesktopRuntime: isDesktopMock,
}));

import {
  aiDialogueEngine,
  buildCharacterSystemPrompt,
  buildContextUserPrompt,
  extractJsonObject,
  MAX_HISTORY_TURNS,
  parseAiDialogueResponse,
} from './aiDialogueEngine';

const ENABLED_AI_SETTINGS: AiDialogueSettings = {
  enabled: true,
  endpoint: 'https://api.siliconflow.cn/v1/chat/completions',
  apiKey: 'sk-test-token',
  model: 'Qwen/Qwen2.5-7B-Instruct',
  temperature: 0.75,
  maxTokens: 200,
  timeoutMs: 6000,
  autoTriggerOnBreak: true,
  autoTriggerOnFocusComplete: true,
};

describe('characterCards & aiDialogueEngine', () => {
  beforeEach(() => {
    aiDialogueEngine.clearHistory();
    invokeMock.mockReset();
    isDesktopMock.mockReturnValue(false);
    vi.restoreAllMocks();
  });

  it('provides distinct Xiaoyu and Eri character cards with export/import round-trip', () => {
    expect(XIAOYU_CHARACTER_CARD.allowedExpressions).toEqual([
      'calm',
      'happy',
      'blush',
      'sleepy',
      'think',
    ]);
    expect(ERI_CHARACTER_CARD.allowedExpressions).toEqual([
      'calm',
      'cool',
      'think',
      'smirk',
      'sleepy',
    ]);
    expect(ERI_CHARACTER_CARD.allowedMotions).toEqual([
      'subtle_nod',
      'glance_away',
      'adjust_glasses',
    ]);
    expect(ERI_CHARACTER_CARD.allowedExpressions).not.toContain('blush');

    const customized = getEffectiveCharacterCard('eri', {
      eri: {
        systemPrompt: '你是深夜写代码的绘里，喜欢独立电影长镜头。',
        taboos: ['禁止卖萌'],
      },
    });
    expect(customized.systemPrompt).toContain('独立电影长镜头');
    expect(customized.taboos).toEqual(['禁止卖萌']);
    expect(customized.allowedMotions).toEqual(ERI_CHARACTER_CARD.allowedMotions);

    const exported = exportCharacterCardJson(customized);
    const reimported = parseCharacterCardJson(exported, 'eri');
    expect(reimported.packId).toBe('eri');
    expect(reimported.systemPrompt).toBe(customized.systemPrompt);
    expect(reimported.taboos).toEqual(['禁止卖萌']);

    expect(() => parseCharacterCardJson('not-json')).toThrow();
    expect(() => parseCharacterCardJson('{}')).toThrow();
  });

  it('builds system and context prompts containing character constraints and live state', () => {
    const sys = buildCharacterSystemPrompt(ERI_CHARACTER_CARD);
    expect(sys).toContain('绘里');
    expect(sys).toContain('subtle_nod');
    expect(sys).toContain('adjust_glasses');
    expect(sys).toContain('严禁卖萌');

    const user = buildContextUserPrompt(
      {
        packId: 'eri',
        trigger: 'prop-click',
        localHour: 23,
        theme: 'night',
        sceneId: 'urban-neon-rain',
        weatherLabel: '小雨 14°C',
        activeTodoTitle: '重构音频混音管线',
        recentFocusMinutes: 25,
        todayPomodoros: 3,
        bondLevel: 4,
        propLabel: '旧摄像机',
        propStateLabel: '待机录制',
      },
      ERI_CHARACTER_CARD,
    );
    expect(user).toContain('深夜 23 点');
    expect(user).toContain('雨夜高架霓虹');
    expect(user).toContain('重构音频混音管线');
    expect(user).toContain('旧摄像机');
    expect(user).toContain('Lv.4');
  });

  it('parses fenced JSON, clamps disallowed expressions/motions, and rejects garbage safely', () => {
    const fenced = [
      '当然，这是角色输出：',
      '```json',
      '{"text":"雨停了，高架桥上的尾灯像一段慢放胶片。","expression":"blush","motion":"hop","voiceEmotion":"invalid-mood","tag":"雨夜窗景"}',
      '```',
    ].join('\n');

    expect(extractJsonObject(fenced)).toContain('"text"');

    // Eri forbids 'blush' and 'hop'; must clamp strictly to Eri's allowed lists!
    const parsedEri = parseAiDialogueResponse(fenced, ERI_CHARACTER_CARD);
    expect(parsedEri.ok).toBe(true);
    if (parsedEri.ok) {
      expect(parsedEri.dialogue.text).toBe('雨停了，高架桥上的尾灯像一段慢放胶片。');
      expect(ERI_CHARACTER_CARD.allowedExpressions).toContain(parsedEri.dialogue.expression);
      expect(ERI_CHARACTER_CARD.allowedMotions).toContain(parsedEri.dialogue.motion);
      expect(parsedEri.dialogue.voiceEmotion).toBe(ERI_CHARACTER_CARD.defaultVoiceEmotion);
      expect(parsedEri.dialogue.tag).toBe('雨夜窗景');
    }

    // Rejects empty, garbage, and AI meta-refusal safely without throwing
    expect(parseAiDialogueResponse('', XIAOYU_CHARACTER_CARD).ok).toBe(false);
    expect(parseAiDialogueResponse('{"text":"   "}', XIAOYU_CHARACTER_CARD).ok).toBe(false);
    expect(
      parseAiDialogueResponse('{"text":"作为一个AI语言模型，我无法陪伴"}', XIAOYU_CHARACTER_CARD).ok,
    ).toBe(false);
    expect(parseAiDialogueResponse('plain text without json', XIAOYU_CHARACTER_CARD).ok).toBe(false);

    // Trims overly long output safely
    const longText = '这是一句很长的话，'.repeat(20);
    const parsedLong = parseAiDialogueResponse(
      JSON.stringify({ text: longText, expression: 'happy', motion: 'nod', voiceEmotion: 'warm' }),
      XIAOYU_CHARACTER_CARD,
    );
    expect(parsedLong.ok).toBe(true);
    if (parsedLong.ok) {
      expect(parsedLong.dialogue.text.length).toBeLessThanOrEqual(110);
      expect(parsedLong.dialogue.expression).toBe('happy');
      expect(parsedLong.dialogue.motion).toBe('nod');
      expect(parsedLong.dialogue.voiceEmotion).toBe('warm');
    }
  });

  it('skips when disabled unless forced and invokes Web /__ai/chat proxy with rolling 6-turn history', async () => {
    const disabledRes = await aiDialogueEngine.generateDialogue(
      { packId: 'xiaoyu', trigger: 'chat' },
      { ...ENABLED_AI_SETTINGS, enabled: false },
    );
    expect(disabledRes.ok).toBe(false);

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        messages: Array<{ role: string; content: string }>;
      };
      const turnNo = body.messages.length;
      return new Response(
        JSON.stringify({
          model: 'Qwen/Qwen2.5-7B-Instruct',
          content: JSON.stringify({
            text: `窗边的热茶刚泡好，这是第 ${turnNo} 条上下文回复。`,
            expression: 'happy',
            motion: 'nod',
            voiceEmotion: 'warm',
          }),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    // Generate 8 turns; history must stay capped at MAX_HISTORY_TURNS (6)
    for (let i = 0; i < 8; i += 1) {
      const res = await aiDialogueEngine.generateDialogue(
        { packId: 'xiaoyu', trigger: 'chat', localHour: 15, userMessage: `第${i + 1}次闲聊` },
        ENABLED_AI_SETTINGS,
      );
      expect(res.ok).toBe(true);
    }

    expect(fetchSpy).toHaveBeenCalledTimes(8);
    const history = aiDialogueEngine.getHistory('xiaoyu');
    expect(history).toHaveLength(MAX_HISTORY_TURNS);
    expect(history[0]?.user).toBe('第3次闲聊');
    expect(history[5]?.user).toBe('第8次闲聊');
    expect(aiDialogueEngine.getHistory('eri')).toHaveLength(0);
  });

  it('uses Tauri chat_completion_proxy in desktop runtime and falls back cleanly on network errors', async () => {
    isDesktopMock.mockReturnValue(true);
    invokeMock.mockResolvedValueOnce({
      model: 'deepseek-chat',
      content: '{"text":"这一段先收在这里，去倒杯水。","expression":"cool","motion":"adjust_glasses","voiceEmotion":"cool"}',
    });

    const okRes = await aiDialogueEngine.generateDialogue(
      { packId: 'eri', trigger: 'break', localHour: 22 },
      ENABLED_AI_SETTINGS,
      { recordHistory: false },
    );
    expect(invokeMock).toHaveBeenCalledWith(
      'chat_completion_proxy',
      expect.objectContaining({
        req: expect.objectContaining({
          endpoint: ENABLED_AI_SETTINGS.endpoint,
          model: ENABLED_AI_SETTINGS.model,
          jsonMode: true,
        }),
      }),
    );
    expect(okRes.ok).toBe(true);
    if (okRes.ok) {
      expect(okRes.dialogue.expression).toBe('cool');
      expect(okRes.dialogue.motion).toBe('adjust_glasses');
    }
    expect(aiDialogueEngine.getHistory('eri')).toHaveLength(0);

    // Network/Tauri error must never throw
    invokeMock.mockRejectedValueOnce(new Error('AI 请求超时（>6000ms）'));
    const failRes = await aiDialogueEngine.generateDialogue(
      { packId: 'eri', trigger: 'chat' },
      ENABLED_AI_SETTINGS,
    );
    expect(failRes.ok).toBe(false);
    if (!failRes.ok) {
      expect(failRes.fallbackReason).toContain('超时');
    }
  });

  it('exposes relay/RP presets and imports SillyTavern V2 cards cleanly', () => {
    expect(AI_LLM_PRESETS.some((p) => p.id === 'relay')).toBe(true);
    expect(AI_RECOMMENDED_ROLEPLAY_MODELS.some((m) => m.id.includes('claude'))).toBe(true);
    expect(CHARACTER_CARD_STYLE_PRESETS.filter((p) => p.packId === 'xiaoyu').length).toBeGreaterThanOrEqual(3);
    expect(CHARACTER_CARD_STYLE_PRESETS.filter((p) => p.packId === 'eri').length).toBeGreaterThanOrEqual(3);

    const stV2Json = JSON.stringify({
      spec: 'chara_card_v2',
      data: {
        name: '林绘里',
        description: '喜欢在雨夜天台放映独立胶片电影的都市工程师。',
        personality: '克制冷静、带有一点冷幽默',
      },
    });
    const imported = parseCharacterCardJson(stV2Json, 'eri');
    expect(imported.packId).toBe('eri');
    expect(imported.name).toBe('林绘里');
    expect(imported.systemPrompt).toContain('独立胶片电影');
    expect(imported.systemPrompt).toContain('冷幽默');
  });
});
