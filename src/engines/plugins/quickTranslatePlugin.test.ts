import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiDialogueSettings } from '../../types';
import { pluginHost } from '../pluginHost';

const requestRawChatMock = vi.hoisted(() => vi.fn());

vi.mock('../aiDialogueEngine', async () => {
  const actual = await vi.importActual<typeof import('../aiDialogueEngine')>('../aiDialogueEngine');
  return {
    ...actual,
    requestRawChatCompletion: requestRawChatMock,
  };
});

import {
  formatTranslationMemoNote,
  parseStudyTranslationJson,
  QUICK_TRANSLATE_PLUGIN_ID,
  registerQuickTranslatePlugin,
  translateStudyText,
} from './quickTranslatePlugin';

const TEST_AI: AiDialogueSettings = {
  enabled: true,
  endpoint: 'https://relay.example.com/v1/chat/completions',
  apiKey: 'sk-test-relay',
  model: 'claude-sonnet-4-6',
  temperature: 0.78,
  maxTokens: 220,
  timeoutMs: 8000,
  autoTriggerOnBreak: true,
  autoTriggerOnFocusComplete: true,
  speakReplies: false,
};

describe('quickTranslatePlugin (builtin.quick-translate)', () => {
  beforeEach(() => {
    requestRawChatMock.mockReset();
    pluginHost.unregister(QUICK_TRANSLATE_PLUGIN_ID);
  });

  it('registers and unregisters cleanly through PluginHost with a hud-extra widget', () => {
    const onOpen = vi.fn();
    const dispose = registerQuickTranslatePlugin(onOpen);

    expect(pluginHost.listPlugins().some((p) => p.id === QUICK_TRANSLATE_PLUGIN_ID)).toBe(true);
    const widget = pluginHost.listWidgets('hud-extra').find((w) => w.id === 'quick-translate-hud');
    expect(widget).toBeDefined();
    void widget?.onActivate();
    expect(onOpen).toHaveBeenCalledTimes(1);

    dispose();
    expect(pluginHost.listPlugins().some((p) => p.id === QUICK_TRANSLATE_PLUGIN_ID)).toBe(false);
    expect(
      pluginHost.listWidgets('hud-extra').some((w) => w.id === 'quick-translate-hud'),
    ).toBe(false);
  });

  it('parses structured JSON translation responses and formats clean study memo notes', async () => {
    requestRawChatMock.mockResolvedValueOnce({
      model: 'claude-sonnet-4-6',
      content: JSON.stringify({
        detectedLang: '英文',
        translation: '不期而遇的美好；意外之喜',
        reading: '/ˌser.ənˈdɪp.ə.ti/',
        nuances: ['常指在未刻意寻找时意外发现的美好事物', '文学与随笔中常见'],
        example: 'Finding this quiet café was pure serendipity. 发现这家安静的咖啡馆纯属意外之喜。',
      }),
    });

    const res = await translateStudyText('serendipity', 'zh', TEST_AI);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.detectedLang).toBe('英文');
      expect(res.translation).toContain('意外之喜');
      expect(res.reading).toContain('ser');
      expect(res.nuances).toHaveLength(2);
      const memo = formatTranslationMemoNote(res);
      expect(memo).toContain('[译词] serendipity');
      expect(memo).toContain('读音：');
      expect(memo).toContain('例句：');
    }
  });

  it('handles missing AI configuration, plain-text fallback, and parser rejects cleanly', async () => {
    const missing = await translateStudyText('hello', 'auto', {
      ...TEST_AI,
      endpoint: '',
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.needsAiConfig).toBe(true);
    }

    requestRawChatMock.mockResolvedValueOnce({
      model: 'deepseek-chat',
      content: '温柔的雨夜',
    });
    const plain = await translateStudyText('gentle rainy night', 'zh', TEST_AI);
    expect(plain.ok).toBe(true);
    if (plain.ok) {
      expect(plain.translation).toBe('温柔的雨夜');
      expect(plain.nuances).toEqual([]);
    }

    expect(parseStudyTranslationJson('not json', 'hello')).toBeNull();
    expect(parseStudyTranslationJson('{"translation":"   "}', 'hello')).toBeNull();
  });
});
