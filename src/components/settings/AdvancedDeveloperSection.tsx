import { useState } from 'react';
import { ChevronDown, ChevronUp, Keyboard, Sparkles, Wrench } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useSpaceStore } from '../../store';
import type { StoryUnlockNoticeMode } from '../../types';
import { Button, SegmentedControl, TactileSwitch } from '../ui';
import { AiSettingsSection } from './AiSettingsSection';
import { VoiceSettingsSection } from './VoiceSettingsSection';

type AdvancedTab = 'experience' | 'voice' | 'ai' | 'debug';

const TABS: Array<{ value: AdvancedTab; label: string }> = [
  { value: 'experience', label: '体验' },
  { value: 'voice', label: '语音' },
  { value: 'ai', label: 'AI' },
  { value: 'debug', label: '调试' },
];

export function AdvancedDeveloperSection({
  palette,
  onOpenRigDebug,
}: {
  palette: ThemePalette;
  onOpenRigDebug?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<AdvancedTab>('experience');
  const developerMode = useSpaceStore((s) => Boolean(s.settings.developerMode));
  const updateSettings = useSpaceStore((s) => s.updateSettings);

  return (
    <section className="space-y-3 border-t border-edge pt-3">
      <Button
        variant="outline"
        size="sm"
        block
        leading={Wrench}
        trailing={expanded ? ChevronUp : ChevronDown}
        aria-expanded={expanded}
        onClick={() => setExpanded((open) => !open)}
      >
        高级与调试选项
        <span className="ml-2 rounded bg-selected px-1.5 py-0.5 text-[10px] text-muted">
          {developerMode ? '调试已开' : '按需展开'}
        </span>
      </Button>
      {expanded && (
        <>
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={TABS}
            size="xs"
            variant="groove"
            block
            aria-label="高级与调试选项分类"
          />
          {tab === 'experience' && <ExperienceSettings />}
          {tab === 'voice' && <VoiceSettingsSection palette={palette} mode="advanced" />}
          {tab === 'ai' && <AiSettingsSection palette={palette} mode="advanced" />}
          {tab === 'debug' && (
            <div className="space-y-2.5">
              <TactileSwitch
                size="sm"
                label="开发者模式：在顶部栏与角色悬停处显示 2.5D 调参入口"
                checked={developerMode}
                onChange={(value) => updateSettings({ developerMode: value })}
              />
              <Button variant="tonal" size="sm" block onClick={() => onOpenRigDebug?.()}>
                打开 2.5D 骨骼调参器
              </Button>
              <p className="text-[11px] leading-relaxed text-muted">
                无需开启开发者模式。按 <kbd>Ctrl+Shift+L</kbd> 切换调参器，或在网址后加 <code>?rigDebug=1</code> 直接打开。
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

const UNLOCK_NOTICE_OPTIONS: Array<{ value: StoryUnlockNoticeMode; label: string }> = [
  { value: 'instant', label: '即时提示' },
  { value: 'after-round', label: '本轮结束后' },
  { value: 'silent', label: '静默收集' },
];

function ExperienceSettings() {
  const gentleNoNumberMode = useSpaceStore((s) => s.settings.gentleNoNumberMode ?? false);
  const storySpoilerShield = useSpaceStore((s) => s.settings.storySpoilerShield ?? false);
  const storyUnlockNoticeMode = useSpaceStore((s) => s.settings.storyUnlockNoticeMode ?? 'instant');
  const quickTranslateEnabled = useSpaceStore((s) => s.settings.quickTranslateEnabled !== false);
  const updateSettings = useSpaceStore((s) => s.updateSettings);

  return (
    <div className="space-y-2.5">
      {/* Immersion & Story Experience Preferences */}
      <div className="space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs text-muted">
          <Sparkles className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
          <span>沉浸与故事体验</span>
        </div>

        <TactileSwitch
          label="温和无数字沉浸模式（隐藏剩余分钟与 EXP 压力）"
          size="sm"
          checked={gentleNoNumberMode}
          onChange={(v) => updateSettings({ gentleNoNumberMode: v })}
        />

        <TactileSwitch
          label="故事集防剧透（遮蔽未解锁章节标题与奖励）"
          size="sm"
          checked={storySpoilerShield}
          onChange={(v) => updateSettings({ storySpoilerShield: v })}
        />

        <TactileSwitch
          label="内置插件：窗边译词卡片（Alt+D 快捷查词存便签）"
          size="sm"
          checked={quickTranslateEnabled}
          onChange={(v) => updateSettings({ quickTranslateEnabled: v })}
        />

        <div className="space-y-1">
          <div className="text-[11px] text-muted">里程碑解锁提示时机</div>
          <SegmentedControl
            value={storyUnlockNoticeMode}
            onChange={(mode) => updateSettings({ storyUnlockNoticeMode: mode })}
            options={UNLOCK_NOTICE_OPTIONS}
            variant="groove"
            size="xs"
            block
            aria-label="里程碑解锁提示时机"
          />
        </div>
      </div>

      {/* Keyboard Shortcuts Cheat Sheet */}
      <div className="pt-2 border-t border-edge/70 space-y-1.5">
        <div className="inline-flex items-center gap-1.5 text-xs text-muted">
          <Keyboard className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
          <span>常用快捷键</span>
        </div>
        <div className="grid grid-cols-2 gap-1 text-[10.5px] text-muted">
          <div className="flex items-center justify-between rounded border border-edge/70 bg-bg/60 px-2 py-1">
            <span>启停计时</span>
            <kbd className="font-mono text-[10px] text-ink">Space</kbd>
          </div>
          <div className="flex items-center justify-between rounded border border-edge/70 bg-bg/60 px-2 py-1">
            <span>静音切换</span>
            <kbd className="font-mono text-[10px] text-ink">M</kbd>
          </div>
          <div className="flex items-center justify-between rounded border border-edge/70 bg-bg/60 px-2 py-1">
            <span>效率抽屉</span>
            <kbd className="font-mono text-[10px] text-ink">T</kbd>
          </div>
          <div className="flex items-center justify-between rounded border border-edge/70 bg-bg/60 px-2 py-1">
            <span>收起弹窗</span>
            <kbd className="font-mono text-[10px] text-ink">Esc</kbd>
          </div>
          <div className="flex items-center justify-between rounded border border-edge/70 bg-bg/60 px-2 py-1 col-span-2">
            <span>窗边译词卡片（内置插件）</span>
            <kbd className="font-mono text-[10px] text-ink">Alt+D</kbd>
          </div>
        </div>
      </div>
    </div>
  );
}
