import {
  ArrowDownLeft,
  ArrowDownRight,
  Clock,
  Keyboard,
  PictureInPicture2,
  Sparkles,
} from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import { useSpaceStore } from '../../store';
import type {
  CloseBehavior,
  CornerPosition,
  PetSizePreset,
  StoryUnlockNoticeMode,
} from '../../types';
import { AnalogSlider, Button, SegmentedControl, TactileSwitch } from '../ui';

const CLOCK_POSITIONS: Array<{
  value: CornerPosition;
  icon: typeof ArrowDownLeft;
  hint: string;
}> = [
  { value: 'bottom-left', icon: ArrowDownLeft, hint: '时钟在左下角' },
  { value: 'bottom-right', icon: ArrowDownRight, hint: '时钟在右下角' },
];

const CLOSE_BEHAVIOR_OPTIONS: Array<{ value: CloseBehavior; label: string }> = [
  { value: 'pet', label: 'Q版桌宠' },
  { value: 'tray', label: '托盘' },
  { value: 'exit', label: '退出' },
];

const PET_SIZE_OPTIONS: Array<{ value: PetSizePreset; label: string }> = [
  { value: 'sm', label: '小' },
  { value: 'md', label: '中' },
  { value: 'lg', label: '大' },
];

const UNLOCK_NOTICE_OPTIONS: Array<{ value: StoryUnlockNoticeMode; label: string }> = [
  { value: 'instant', label: '即时提示' },
  { value: 'after-round', label: '本轮结束后' },
  { value: 'silent', label: '静默收集' },
];

export function ClockIdleSection({
  palette,
  isDesktop = false,
  onEnterPetMode,
}: {
  palette: ThemePalette;
  isDesktop?: boolean;
  onEnterPetMode?: () => void;
}) {
  void palette;
  const clockPosition = useSpaceStore((s) => s.settings.clockPosition);
  const idleFadeSeconds = useSpaceStore((s) => s.settings.idleFadeSeconds);
  const closeBehavior = useSpaceStore((s) => s.settings.closeBehavior ?? 'pet');
  const petSize = useSpaceStore((s) => s.settings.petSize ?? 'md');
  const gentleNoNumberMode = useSpaceStore((s) => s.settings.gentleNoNumberMode ?? false);
  const storySpoilerShield = useSpaceStore((s) => s.settings.storySpoilerShield ?? false);
  const storyUnlockNoticeMode = useSpaceStore((s) => s.settings.storyUnlockNoticeMode ?? 'instant');
  const updateSettings = useSpaceStore((s) => s.updateSettings);

  return (
    <div className="pt-3 border-t border-edge space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Clock className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
          <span>时钟卡片位置</span>
        </span>
        <SegmentedControl
          value={clockPosition}
          onChange={(pos) => updateSettings({ clockPosition: pos })}
          options={CLOCK_POSITIONS}
          variant="groove"
          size="xs"
          aria-label="时钟卡片位置"
        />
      </div>

      <AnalogSlider
        label="静默自动淡出（0 为常显）"
        min={0}
        max={20}
        step={2}
        value={idleFadeSeconds}
        format={(v) => (v > 0 ? `${v} 秒` : '常显')}
        onChange={(v) => updateSettings({ idleFadeSeconds: v })}
      />

      <div className="pt-2 border-t border-edge/70 space-y-2">
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="inline-flex items-center gap-1.5 text-muted shrink-0">
            <PictureInPicture2 className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
            <span>关窗行为</span>
          </span>
          <SegmentedControl
            value={closeBehavior}
            onChange={(mode) => updateSettings({ closeBehavior: mode })}
            options={CLOSE_BEHAVIOR_OPTIONS}
            variant="groove"
            size="xs"
            aria-label="桌面关窗行为"
          />
        </div>

        <div className="flex items-center justify-between text-xs gap-2">
          <span className="text-muted">桌宠尺寸</span>
          <SegmentedControl
            value={petSize}
            onChange={(size) => updateSettings({ petSize: size })}
            options={PET_SIZE_OPTIONS}
            variant="groove"
            size="xs"
            aria-label="Q 版桌宠尺寸"
          />
        </div>

        {isDesktop && onEnterPetMode && (
          <Button
            variant="tonal"
            size="xs"
            block
            leading={PictureInPicture2}
            onClick={onEnterPetMode}
          >
            立即缩成 Q 版桌宠伴学
          </Button>
        )}
      </div>

      {/* Immersion & Story Experience Preferences */}
      <div className="pt-2 border-t border-edge/70 space-y-2">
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
        </div>
      </div>
    </div>
  );
}
