import { useRef, useState, type ChangeEvent } from 'react';
import {
  Download,
  MessageSquare,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  AI_LLM_PRESETS,
  AI_RECOMMENDED_ROLEPLAY_MODELS,
  CHARACTER_CARD_STYLE_PRESETS,
  exportCharacterCardJson,
  getDefaultCharacterCard,
  getEffectiveCharacterCard,
  parseCharacterCardJson,
} from '../../config/characterCards';
import type { ThemePalette } from '../../config/themes';
import { aiDialogueEngine, type AiDialogueOutput } from '../../engines/aiDialogueEngine';
import { DEFAULT_AI_SETTINGS, useSpaceStore } from '../../store/useSpaceStore';
import type { CharacterCardSpec } from '../../types';
import { AnalogSlider, Button, cn, TactileSwitch } from '../ui';

export interface AiSettingsSectionProps {
  palette?: ThemePalette;
  mode: 'core' | 'advanced';
}

function splitLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function extractOrigin(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function AiSettingsSection({ palette, mode }: AiSettingsSectionProps) {
  void palette;
  const ai = useSpaceStore((s) => s.settings.ai ?? DEFAULT_AI_SETTINGS);
  const updateAiSettings = useSpaceStore((s) => s.updateAiSettings);
  const companionPack = useSpaceStore((s) => s.settings.companionPack ?? 'xiaoyu');
  const theme = useSpaceStore((s) => s.settings.theme);

  const [testing, setTesting] = useState(false);
  const [previewBubble, setPreviewBubble] = useState<{
    dialogue: AiDialogueOutput;
    latencyMs: number;
    model?: string;
  } | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const keyBoundOriginRef = useRef<string | null>(
    ai.apiKey.trim() ? extractOrigin(ai.endpoint) : null,
  );

  const activeCard = getEffectiveCharacterCard(companionPack, ai.customCardOverrides);
  const defaultCard = getDefaultCharacterCard(companionPack);
  const hasCustomOverride = Boolean(ai.customCardOverrides?.[companionPack]);

  const updateActiveCardOverride = (patch: Partial<CharacterCardSpec>) => {
    const existing = ai.customCardOverrides?.[companionPack] ?? {};
    updateAiSettings({
      customCardOverrides: {
        ...(ai.customCardOverrides ?? {}),
        [companionPack]: {
          ...existing,
          ...patch,
        },
      },
    });
  };

  const replaceActiveCardOverride = (patch: Partial<CharacterCardSpec>) => {
    const nextOverrides = { ...(ai.customCardOverrides ?? {}) };
    if (Object.keys(patch).length === 0) {
      delete nextOverrides[companionPack];
    } else {
      nextOverrides[companionPack] = { ...patch };
    }
    updateAiSettings({ customCardOverrides: nextOverrides });
  };

  const handleEndpointChange = (nextEndpoint: string, nextModel?: string) => {
    const nextOrigin = extractOrigin(nextEndpoint);
    const hasKey = Boolean(ai.apiKey.trim());
    const boundOrigin = keyBoundOriginRef.current ?? (hasKey ? extractOrigin(ai.endpoint) : null);
    const shouldClearKey = hasKey && (!nextOrigin || !boundOrigin || nextOrigin !== boundOrigin);
    if (shouldClearKey) {
      keyBoundOriginRef.current = null;
    }
    updateAiSettings({
      endpoint: nextEndpoint,
      ...(nextModel !== undefined ? { model: nextModel } : {}),
      ...(shouldClearKey ? { apiKey: '' } : {}),
    });
    if (shouldClearKey) {
      setNotice({
        kind: 'ok',
        text: '接口域名已变更或清空，为防密钥发送到其他服务商已自动清空原 API Key',
      });
    } else {
      setNotice(null);
    }
  };

  const handleResetActiveCard = () => {
    const nextOverrides = { ...(ai.customCardOverrides ?? {}) };
    delete nextOverrides[companionPack];
    updateAiSettings({ customCardOverrides: nextOverrides });
    setNotice({ kind: 'ok', text: `已恢复「${defaultCard.name}」默认角色卡人设` });
  };

  const handleExportCard = () => {
    try {
      const json = exportCharacterCardJson(activeCard);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const filename = `character-card-${activeCard.packId}.json`;

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      setNotice({ kind: 'ok', text: `已导出角色卡 ${filename}` });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '导出角色卡失败',
      });
    }
  };

  const handleImportCard = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const raw = await file.text();
      const imported = parseCharacterCardJson(raw, companionPack);
      updateActiveCardOverride({
        name: imported.name,
        archetype: imported.archetype,
        systemPrompt: imported.systemPrompt,
        speakingStyle: imported.speakingStyle,
        taboos: imported.taboos,
        sampleDialogues: imported.sampleDialogues,
        allowedExpressions: imported.allowedExpressions,
        allowedMotions: imported.allowedMotions,
        defaultVoiceEmotion: imported.defaultVoiceEmotion,
      });
      setNotice({ kind: 'ok', text: `已导入角色卡「${imported.name}」到当前伙伴` });
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '导入角色卡失败',
      });
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setNotice(null);
    setPreviewBubble(null);
    try {
      const res = await aiDialogueEngine.generateDialogue(
        {
          packId: companionPack,
          trigger: 'chat',
          localHour: new Date().getHours(),
          theme,
          userMessage: '刚刚点开设置测试连线，打个简短招呼吧。',
        },
        ai,
        { force: true, recordHistory: false },
      );

      if (res.ok) {
        setPreviewBubble({
          dialogue: res.dialogue,
          latencyMs: res.latencyMs,
          model: res.model,
        });
        setNotice({
          kind: 'ok',
          text: `连线成功（${res.latencyMs}ms · ${res.model ?? ai.model}）`,
        });
      } else {
        setNotice({ kind: 'err', text: res.fallbackReason });
      }
    } finally {
      setTesting(false);
    }
  };

  const activePreset = AI_LLM_PRESETS.find(
    (p) => p.endpoint === ai.endpoint.trim(),
  );
  const packStylePresets = CHARACTER_CARD_STYLE_PRESETS.filter(
    (p) => p.packId === (companionPack === 'eri' ? 'eri' : 'xiaoyu'),
  );

  const status = (
    notice && (
      <p
        className={cn(
          'rounded-ctl border px-2 py-1 text-[10.5px] leading-relaxed',
          notice.kind === 'ok'
            ? 'border-accent/60 bg-selected text-ink'
            : 'border-danger/60 bg-danger/10 text-danger',
        )}
      >
        {notice.text}
      </p>
    )
  );

  if (mode === 'advanced') {
    return (
      <div className="space-y-2.5">
        {/* Auto triggers & AI Voice Toggle */}
        <div className="space-y-1.5 pt-0.5">
          <TactileSwitch
            label="AI 对话自动语音朗读"
            description="默认关闭（推荐仅文字，零延迟零 TTS 消耗；需要时可点气泡小喇叭单句朗读）"
            size="sm"
            checked={ai.speakReplies === true}
            onChange={(v) => updateAiSettings({ speakReplies: v })}
          />
          <TactileSwitch
            label="进入番茄小憩时自动 AI 闲聊"
            size="sm"
            checked={ai.autoTriggerOnBreak}
            onChange={(v) => updateAiSettings({ autoTriggerOnBreak: v })}
          />
          <TactileSwitch
            label="完成专注目标时生成 AI 鼓励"
            size="sm"
            checked={ai.autoTriggerOnFocusComplete}
            onChange={(v) => updateAiSettings({ autoTriggerOnFocusComplete: v })}
          />
        </div>

        {/* Temperature & Timeout */}
        <div className="space-y-2 pt-0.5">
          <AnalogSlider
            label="表达温度（创意度）"
            min={0.2}
            max={1.3}
            step={0.05}
            value={ai.temperature}
            format={(v) => v.toFixed(2)}
            onChange={(v) => updateAiSettings({ temperature: v })}
          />
          <AnalogSlider
            label="响应超时上限"
            min={2000}
            max={20000}
            step={1000}
            value={ai.timeoutMs}
            format={(v) => `${Math.round(v / 1000)}s`}
            onChange={(v) => updateAiSettings({ timeoutMs: v })}
          />
        </div>

        {/* Active Character Card Editor & JSON Import/Export */}
        <div className="rounded-ctl border border-edge bg-surface/50 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-medium text-ink truncate">
                当前角色卡：{activeCard.name}
              </div>
              <div className="text-[10px] text-muted truncate">{activeCard.archetype}</div>
            </div>
            <Button
              variant="ghost"
              size="xs"
              leading={RotateCcw}
              disabled={!hasCustomOverride}
              onClick={handleResetActiveCard}
              title="恢复当前角色的默认提示词与风格"
            >
              重置
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <label className="block space-y-0.5">
              <span className="text-[10px] text-muted">角色称呼</span>
              <input
                value={activeCard.name}
                onChange={(e) => updateActiveCardOverride({ name: e.target.value })}
                aria-label="角色称呼"
                className="w-full rounded-ctl border border-edge-strong bg-bg/75 px-2 py-1 text-[10.5px] text-ink outline-none"
              />
            </label>
            <label className="block space-y-0.5">
              <span className="text-[10px] text-muted">人设定位</span>
              <input
                value={activeCard.archetype}
                onChange={(e) => updateActiveCardOverride({ archetype: e.target.value })}
                aria-label="人设定位"
                className="w-full rounded-ctl border border-edge-strong bg-bg/75 px-2 py-1 text-[10.5px] text-ink outline-none"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-[10.5px] text-muted">核心人设提示词 (System Prompt)</span>
            <textarea
              rows={4}
              value={activeCard.systemPrompt}
              onChange={(e) => updateActiveCardOverride({ systemPrompt: e.target.value })}
              aria-label="核心人设提示词"
              className="w-full rounded-ctl border border-edge-strong bg-bg/75 px-2 py-1.5 text-[10.5px] leading-relaxed text-ink outline-none resize-y placeholder:text-muted/70"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10.5px] text-muted">说话风格（每行一条）</span>
            <textarea
              rows={2}
              value={activeCard.speakingStyle.join('\n')}
              onChange={(e) =>
                updateActiveCardOverride({ speakingStyle: splitLines(e.target.value) })
              }
              aria-label="说话风格"
              className="w-full rounded-ctl border border-edge-strong bg-bg/75 px-2 py-1.5 text-[10.5px] leading-relaxed text-ink outline-none resize-y"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10.5px] text-muted">角色禁忌（每行一条）</span>
            <textarea
              rows={2}
              value={activeCard.taboos.join('\n')}
              onChange={(e) => updateActiveCardOverride({ taboos: splitLines(e.target.value) })}
              aria-label="角色禁忌"
              className="w-full rounded-ctl border border-edge-strong bg-bg/75 px-2 py-1.5 text-[10.5px] leading-relaxed text-ink outline-none resize-y"
            />
          </label>

          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              void handleImportCard(e);
            }}
          />

          <div className="grid grid-cols-2 gap-1.5 pt-0.5">
            <Button
              variant="outline"
              size="xs"
              block
              leading={Download}
              onClick={handleExportCard}
            >
              导出角色卡 JSON
            </Button>
            <Button
              variant="outline"
              size="xs"
              block
              leading={Upload}
              onClick={() => importInputRef.current?.click()}
            >
              导入角色卡 JSON
            </Button>
          </div>
        </div>
        {status}
      </div>
    );
  }

  return (
    <div className="pt-3 border-t border-edge space-y-2.5">
      <TactileSwitch
        label="启用 AI 角色自由对话"
        icon={Sparkles}
        size="sm"
        checked={ai.enabled}
        onChange={(nextEnabled) => {
          setNotice(null);
          updateAiSettings({ enabled: nextEnabled });
        }}
      />

      {ai.enabled && (
        <div className="rounded-ctl border border-edge bg-bg/75 p-3 space-y-2.5">
          {/* Quick LLM provider presets */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>接口厂商 / 中转站预设</span>
              {activePreset && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-selected text-accent-ink">
                  {activePreset.label}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {AI_LLM_PRESETS.map((preset) => {
                const selected = ai.endpoint.trim() === preset.endpoint;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.hint}
                    onClick={() => {
                      handleEndpointChange(preset.endpoint, preset.model);
                    }}
                    className={cn(
                      'cs-tactile-press rounded-ctl border px-2 py-1.5 text-left transition-colors',
                      selected
                        ? 'border-accent bg-selected text-ink'
                        : 'border-edge bg-transparent text-muted hover:bg-hover hover:text-ink',
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium truncate">{preset.label}</span>
                      <span className="text-[9.5px] px-1 rounded bg-surface/80 text-accent-ink shrink-0">
                        {preset.tag}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Endpoint / API Key / Recommended Roleplay Model Picker */}
          <div className="space-y-1.5">
            <input
              value={ai.endpoint}
              onChange={(e) => handleEndpointChange(e.target.value)}
              placeholder="OpenAI 兼容接口地址（中转站直接填 https://域名/v1/chat/completions）"
              aria-label="AI 对话接口地址"
              className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
            />
            <input
              type="password"
              value={ai.apiKey}
              onChange={(e) => {
                const nextKey = e.target.value;
                keyBoundOriginRef.current = nextKey.trim() ? extractOrigin(ai.endpoint) : null;
                updateAiSettings({ apiKey: nextKey });
              }}
              placeholder="API Key（仅存本机；导出备份时自动脱敏，Ollama 可留空）"
              aria-label="AI API Key"
              className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
            />

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px] text-muted">
                <span>角色扮演推荐模型（可点选或下方手填）</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {AI_RECOMMENDED_ROLEPLAY_MODELS.map((m) => {
                  const selected = ai.model.trim() === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      title={`${m.vendorHint} · ${m.note}`}
                      onClick={() => updateAiSettings({ model: m.id })}
                      className={cn(
                        'cs-tactile-press rounded-full border px-2 py-0.5 text-[10px] transition-colors',
                        selected
                          ? 'border-accent bg-selected text-accent-ink font-medium'
                          : 'border-edge bg-transparent text-muted hover:bg-hover hover:text-ink',
                      )}
                    >
                      {m.label.split(' (')[0]}
                    </button>
                  );
                })}
              </div>
              <input
                value={ai.model}
                onChange={(e) => updateAiSettings({ model: e.target.value })}
                placeholder="自定义模型名（如 claude-sonnet-4-6 / deepseek-chat / gemini-2.5-flash）"
                aria-label="AI 模型名称"
                className="w-full rounded-ctl border border-edge-strong bg-surface/50 px-2.5 py-1.5 text-[11px] text-ink outline-none placeholder:text-muted/70"
              />
            </div>
          </div>

          {/* Curated Persona Style Presets */}
          <div className="space-y-1">
            <span className="text-[10.5px] text-muted">快速套用人设风格模板</span>
            <div className="grid grid-cols-3 gap-1">
              {packStylePresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  title={preset.description}
                  onClick={() => {
                    if (Object.keys(preset.patch).length === 0) {
                      handleResetActiveCard();
                    } else {
                      // Replace override cleanly from base defaults so prior preset fields never leak
                      replaceActiveCardOverride(preset.patch);
                      setNotice({ kind: 'ok', text: `已套用人设风格「${preset.label}」` });
                    }
                  }}
                  className="cs-tactile-press rounded-ctl border border-edge bg-bg/70 px-1.5 py-1 text-left hover:border-accent/70 hover:bg-hover transition-colors"
                >
                  <div className="text-[10.5px] font-medium text-ink truncate">
                    {preset.label}
                  </div>
                  <div className="text-[9px] text-accent-ink truncate">{preset.tag}</div>
                </button>
              ))}
            </div>
          </div>

          <Button
            variant="tonal"
            block
            size="sm"
            leading={MessageSquare}
            loading={testing}
            onClick={() => void handleTestConnection()}
          >
            {testing ? '测试连接中...' : '测试连接'}
          </Button>

          {previewBubble && (
            <div className="rounded-ctl border border-accent/60 bg-surface/80 p-2.5 space-y-1">
              <div className="flex items-center justify-between gap-1 text-[10px] text-muted">
                <span className="font-medium text-accent-ink">
                  {activeCard.name}
                  {previewBubble.dialogue.tag ? ` · ${previewBubble.dialogue.tag}` : ''}
                </span>
                <span>
                  {previewBubble.dialogue.expression} / {previewBubble.dialogue.motion} /{' '}
                  {previewBubble.dialogue.voiceEmotion}
                </span>
              </div>
              <p className="text-[11.5px] leading-relaxed text-ink">
                “{previewBubble.dialogue.text}”
              </p>
            </div>
          )}

          {status}
        </div>
      )}
    </div>
  );
}
