import { useState, type FormEvent } from 'react';
import {
  Check,
  Clock,
  Coffee,
  Feather,
  Loader2,
  RefreshCw,
  SendHorizontal,
  Settings2,
  Volume2,
  X,
} from 'lucide-react';
import {
  COMPANION_NAME,
  type CompanionDialogue,
  type DialogueChoice,
} from '../../config/companionDialogues';
import type { ThemePalette } from '../../config/themes';
import type { VoiceRuntimeState } from '../../engines/voiceEngine';
import { Button, cn, IconButton, Surface } from '../ui';

interface CompanionBubbleProps {
  companionName?: string;
  dialogue: CompanionDialogue;
  replyText: string | null;
  bubbleSticky: boolean;
  isBreakActive: boolean;
  voiceRuntime: VoiceRuntimeState;
  palette: ThemePalette;
  onToggleSpeak: () => void;
  onChangeTopic: () => void;
  onChooseReply: (choice: DialogueChoice) => void;
  onCompleteSchedule?: (scheduleId: string) => void;
  onSnoozeSchedule?: (scheduleId: string, minutes: number) => void;
  aiEnabled?: boolean;
  aiThinking?: boolean;
  rightPanelOpen?: boolean;
  onOpenSettings?: () => void;
  onSendMessage?: (text: string) => void;
  onClose: () => void;
}

export function CompanionBubble({
  companionName = COMPANION_NAME,
  dialogue,
  replyText,
  bubbleSticky,
  isBreakActive,
  voiceRuntime,
  palette,
  onToggleSpeak,
  onChangeTopic,
  onChooseReply,
  onCompleteSchedule,
  onSnoozeSchedule,
  aiEnabled = false,
  aiThinking = false,
  rightPanelOpen = false,
  onOpenSettings,
  onSendMessage,
  onClose,
}: CompanionBubbleProps) {
  void palette;
  const [draft, setDraft] = useState('');
  const speakActive = voiceRuntime.speaking || voiceRuntime.loading;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || aiThinking || !onSendMessage) return;
    setDraft('');
    onSendMessage(cleaned);
  };

  return (
    <section
      aria-label={`${companionName}对话气泡`}
      className={cn(
        'fixed top-[4.5rem] left-1/2 -translate-x-1/2 md:top-[15%] md:translate-x-0 pointer-events-none flex justify-center w-[min(90vw,21rem)] transition-[left] duration-200',
        rightPanelOpen ? 'md:left-6 z-[32]' : 'md:left-[61.5%] z-[25]',
      )}
    >
      <Surface
        level="dialog"
        role="status"
        aria-live="polite"
        className={cn(
          'cs-panel-enter pointer-events-auto relative w-full px-4 py-3.5 text-xs',
          isBreakActive && 'border-accent/55',
        )}
      >
        <span
          aria-hidden="true"
          className="font-serif text-2xl leading-none select-none pointer-events-none absolute top-2.5 right-14 opacity-15 text-accent-ink"
        >
          ❞
        </span>

        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="inline-flex items-center gap-1.5">
            {isBreakActive ? (
              <Coffee className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
            ) : (
              <Feather className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
            )}
            <span className="font-serif text-[13px] font-medium tracking-wider text-ink">
              {companionName}
            </span>
            <span className="opacity-35 text-muted">·</span>
            <span className="text-[10.5px] tracking-widest uppercase px-1.5 py-0.5 rounded bg-selected text-accent-ink">
              {dialogue.tag}
            </span>
          </div>

          <div className="flex items-center gap-0.5">
            <IconButton
              icon={voiceRuntime.loading ? Loader2 : Volume2}
              label={voiceRuntime.speaking ? '停止朗读' : '朗读这句话'}
              title={
                voiceRuntime.loading
                  ? `正在合成${companionName}语音...`
                  : voiceRuntime.speaking
                    ? '停止朗读'
                    : `让${companionName}朗读这句`
              }
              size="sm"
              active={speakActive}
              onClick={onToggleSpeak}
              className={cn(voiceRuntime.loading && '[&_svg]:animate-spin')}
            />
            {(bubbleSticky || !dialogue.choices) && (
              <IconButton icon={RefreshCw} label="换个话题" size="sm" onClick={onChangeTopic} />
            )}
            <IconButton icon={X} label="收起对话" size="sm" onClick={onClose} />
          </div>
        </div>

        <p className="font-serif text-[13.5px] leading-[1.72] tracking-[0.02em] text-ink break-words">
          {replyText ?? dialogue.text}
        </p>

        {!replyText && dialogue.fallbackHint && (
          <div className="mt-2 rounded-ctl border border-edge bg-bg/75 px-2.5 py-1.5 space-y-1.5 text-[10.5px] leading-snug text-muted overflow-hidden">
            <p className="break-words [overflow-wrap:anywhere]">{dialogue.fallbackHint}</p>
            {dialogue.needsAiConfig && onOpenSettings && (
              <Button
                variant="outline"
                size="xs"
                leading={Settings2}
                onClick={onOpenSettings}
              >
                前往配置 AI 接口
              </Button>
            )}
          </div>
        )}

        {!replyText && dialogue.choices && dialogue.choices.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {dialogue.choices.map((choice) => (
              <Button
                key={choice.label}
                variant="tonal"
                size="xs"
                onClick={() => onChooseReply(choice)}
                className="rounded-full font-serif tracking-wide"
              >
                {choice.label}
              </Button>
            ))}
          </div>
        )}

        {!replyText && dialogue.scheduleId && (onCompleteSchedule || onSnoozeSchedule) && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {onCompleteSchedule && (
              <Button
                variant="primary"
                size="xs"
                leading={Check}
                onClick={() => onCompleteSchedule(dialogue.scheduleId!)}
                className="rounded-full"
              >
                标记今日完成
              </Button>
            )}
            {onSnoozeSchedule && (
              <Button
                variant="outline"
                size="xs"
                leading={Clock}
                onClick={() =>
                  onSnoozeSchedule(dialogue.scheduleId!, dialogue.snoozeMinutes ?? 5)
                }
                className="rounded-full"
              >
                {dialogue.snoozeMinutes ?? 5} 分钟后再提醒
              </Button>
            )}
          </div>
        )}

        {aiEnabled && onSendMessage && !dialogue.scheduleId && (
          <form onSubmit={handleSubmit} className="mt-2.5 pt-2 border-t border-edge/80 flex items-center gap-1.5">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              disabled={aiThinking}
              maxLength={140}
              placeholder={aiThinking ? `${companionName}正在思考…` : `回一句给${companionName}…`}
              aria-label={`向${companionName}发送消息`}
              className="flex-1 min-w-0 rounded-ctl border border-edge-strong bg-bg/70 px-2.5 py-1 text-[11.5px] text-ink outline-none placeholder:text-muted/75 focus:border-accent"
            />
            <IconButton
              type="submit"
              icon={aiThinking ? Loader2 : SendHorizontal}
              label="发送消息"
              size="sm"
              disabled={aiThinking || !draft.trim()}
              className={cn(aiThinking && '[&_svg]:animate-spin')}
            />
          </form>
        )}

        {/* Speech tail pointing toward companion on desktop (flips to right edge when dodging open right panel), downward on compact */}
        <div
          aria-hidden="true"
          className={cn(
            'hidden md:block absolute top-6 w-3 h-3 rotate-45 bg-surface',
            rightPanelOpen ? '-right-1.5 border-r border-t' : '-left-1.5 border-l border-b',
            isBreakActive ? 'border-accent/55' : 'border-edge',
          )}
        />
        <div
          aria-hidden="true"
          className={cn(
            'md:hidden absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 border-r border-b bg-surface',
            isBreakActive ? 'border-accent/55' : 'border-edge',
          )}
        />
      </Surface>
    </section>
  );
}
