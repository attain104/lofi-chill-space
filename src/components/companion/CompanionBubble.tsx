import { Coffee, Feather, Loader2, RefreshCw, Volume2, X } from 'lucide-react';
import {
  COMPANION_NAME,
  type CompanionDialogue,
  type DialogueChoice,
} from '../../config/companionDialogues';
import type { ThemePalette } from '../../config/themes';
import type { VoiceRuntimeState } from '../../engines/voiceEngine';

interface CompanionBubbleProps {
  dialogue: CompanionDialogue;
  replyText: string | null;
  bubbleSticky: boolean;
  isBreakActive: boolean;
  voiceRuntime: VoiceRuntimeState;
  palette: ThemePalette;
  onToggleSpeak: () => void;
  onChangeTopic: () => void;
  onChooseReply: (choice: DialogueChoice) => void;
  onClose: () => void;
}

export function CompanionBubble({
  dialogue,
  replyText,
  bubbleSticky,
  isBreakActive,
  voiceRuntime,
  palette,
  onToggleSpeak,
  onChangeTopic,
  onChooseReply,
  onClose,
}: CompanionBubbleProps) {
  return (
    <section
      aria-label="小屿对话气泡"
      className="fixed top-[4.5rem] left-1/2 -translate-x-1/2 md:top-[15%] md:left-[61.5%] md:translate-x-0 z-[25] pointer-events-none flex justify-center w-[min(90vw,21rem)]"
    >
      <div
        role="status"
        aria-live="polite"
        className="cs-panel-enter cs-washi-card pointer-events-auto relative w-full rounded-2xl border px-4 py-3.5 text-xs shadow-2xl backdrop-blur-xl"
        style={{
          backgroundColor: `${palette.surface}f2`,
          borderColor: isBreakActive ? palette.accent : palette.border,
          color: palette.ink,
        }}
      >
        <span
          aria-hidden="true"
          className="font-serif text-2xl leading-none select-none pointer-events-none absolute top-2.5 right-14 opacity-15"
          style={{ color: palette.accent }}
        >
          ❞
        </span>

        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="inline-flex items-center gap-1.5">
            {isBreakActive ? (
              <Coffee className="w-3.5 h-3.5" style={{ color: palette.accent }} />
            ) : (
              <Feather className="w-3.5 h-3.5" style={{ color: palette.accent }} />
            )}
            <span className="font-serif text-[13px] font-medium tracking-wider">
              {COMPANION_NAME}
            </span>
            <span className="opacity-35">·</span>
            <span
              className="text-[10.5px] tracking-widest uppercase px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: `${palette.accent}18`,
                color: palette.accent,
              }}
            >
              {dialogue.tag}
            </span>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onToggleSpeak}
              className="p-1 rounded-md transition-all hover:bg-black/5"
              style={{
                color:
                  voiceRuntime.speaking || voiceRuntime.loading
                    ? palette.accent
                    : palette.ink,
                opacity: voiceRuntime.speaking || voiceRuntime.loading ? 1 : 0.6,
              }}
              title={
                voiceRuntime.loading
                  ? '正在合成小屿语音...'
                  : voiceRuntime.speaking
                    ? '停止朗读'
                    : '让小屿朗读这句'
              }
              aria-label={voiceRuntime.speaking ? '停止朗读' : '朗读这句话'}
            >
              {voiceRuntime.loading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Volume2 className="w-3 h-3" />
              )}
            </button>
            {(bubbleSticky || !dialogue.choices) && (
              <button
                type="button"
                onClick={onChangeTopic}
                className="p-1 rounded-md opacity-55 hover:opacity-100 hover:bg-black/5 transition-all"
                title="换个话题"
                aria-label="换个话题"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md opacity-55 hover:opacity-100 hover:bg-black/5 transition-all"
              title="收起对话"
              aria-label="收起对话"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>

        <p className="font-serif text-[13.5px] leading-[1.72] tracking-[0.02em]">
          {replyText ?? dialogue.text}
        </p>

        {!replyText && dialogue.choices && dialogue.choices.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {dialogue.choices.map((choice) => (
              <button
                key={choice.label}
                type="button"
                onClick={() => onChooseReply(choice)}
                className="cs-tactile-press rounded-full border px-3 py-1 font-serif text-[11.5px] tracking-wide transition-all hover:-translate-y-[1px]"
                style={{
                  borderColor: `${palette.accent}88`,
                  color: palette.ink,
                  backgroundColor: `${palette.accent}16`,
                }}
              >
                {choice.label}
              </button>
            ))}
          </div>
        )}

        {/* Speech tail pointing left toward Xiaoyu on desktop, downward on compact */}
        <div
          aria-hidden="true"
          className="hidden md:block absolute top-6 -left-1.5 w-3 h-3 rotate-45 border-l border-b"
          style={{
            backgroundColor: palette.surface,
            borderColor: isBreakActive ? palette.accent : palette.border,
          }}
        />
        <div
          aria-hidden="true"
          className="md:hidden absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 rotate-45 border-r border-b"
          style={{
            backgroundColor: palette.surface,
            borderColor: isBreakActive ? palette.accent : palette.border,
          }}
        />
      </div>
    </section>
  );
}
