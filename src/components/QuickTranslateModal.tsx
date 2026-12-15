import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Languages,
  ListPlus,
  Settings2,
  Sparkles,
  X,
} from 'lucide-react';
import type { ThemePalette } from '../config/themes';
import {
  formatTranslationMemoNote,
  QUICK_TRANSLATE_PLUGIN_ID,
  translateStudyText,
  type StudyTranslationResult,
  type TranslateTargetLang,
} from '../engines/plugins/quickTranslatePlugin';
import { useProductivityStore, useSpaceStore } from '../store';
import { Button, cn, IconButton, SegmentedControl, Surface } from './ui';

export interface QuickTranslateModalProps {
  palette?: ThemePalette;
  onOpenSettings?: () => void;
  onClose: () => void;
}

const TARGET_OPTIONS: Array<{ value: TranslateTargetLang; label: string }> = [
  { value: 'auto', label: '自动互译' },
  { value: 'zh', label: '译中文' },
  { value: 'en', label: '译英文' },
  { value: 'ja', label: '译日文' },
];

export function QuickTranslateModal({
  palette,
  onOpenSettings,
  onClose,
}: QuickTranslateModalProps) {
  void palette;
  const aiSettings = useSpaceStore((s) => s.settings.ai);
  const addMemo = useProductivityStore((s) => s.addMemo);
  const addTodo = useProductivityStore((s) => s.addTodo);

  const [sourceText, setSourceText] = useState('');
  const [targetLang, setTargetLang] = useState<TranslateTargetLang>('auto');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<StudyTranslationResult | null>(null);
  const [error, setError] = useState<{
    text: string;
    needsAiConfig?: boolean;
    retryable?: boolean;
  } | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const reqSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      reqSeqRef.current += 1;
    };
  }, []);

  const invalidatePendingAndStale = () => {
    reqSeqRef.current += 1;
    setLoading(false);
    setResult(null);
    setError(null);
    setFeedback(null);
  };

  const runTranslate = async () => {
    const cleaned = sourceText.trim();
    if (!cleaned || loading) return;
    const mySeq = ++reqSeqRef.current;
    setLoading(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await translateStudyText(cleaned, targetLang, aiSettings);
      if (mySeq !== reqSeqRef.current) return;
      if (res.ok) {
        setResult(res);
      } else {
        setResult(null);
        setError({
          text: res.error,
          needsAiConfig: res.needsAiConfig,
          retryable: res.retryable,
        });
      }
    } finally {
      if (mySeq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runTranslate();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      void runTranslate();
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.translation);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setFeedback('无法访问剪贴板，请手动选中复制');
    }
  };

  const handleSaveToMemo = async () => {
    const content = result
      ? formatTranslationMemoNote(result)
      : sourceText.trim()
        ? `[生词速记] ${sourceText.trim()}`
        : '';
    if (!content) return;
    await addMemo(content);
    setFeedback('已存入右侧「便签」生词本');
  };

  const handleSaveToTodo = async () => {
    const title = result
      ? `复习：${result.sourceText.slice(0, 28)}`
      : sourceText.trim()
        ? `查阅：${sourceText.trim().slice(0, 28)}`
        : '';
    if (!title) return;
    await addTodo(title);
    setFeedback('已加入「待办」复习清单');
  };

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <Surface
        level="dialog"
        role="dialog"
        aria-label="窗边译词卡片"
        className="cs-panel-enter fixed top-16 right-4 sm:right-6 z-40 w-[23rem] max-w-[calc(100vw-2rem)] p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Languages className="w-4 h-4 text-accent-ink shrink-0" strokeWidth={1.75} />
              <h2 className="font-serif text-[14.5px] font-medium tracking-wider text-ink truncate">
                窗边译词卡片
              </h2>
              <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-selected text-accent-ink shrink-0">
                Alt+D
              </span>
            </div>
            <p className="text-[10px] text-muted mt-0.5 truncate">
              插件 {QUICK_TRANSLATE_PLUGIN_ID} · 复用已配置的 AI 接口
            </p>
          </div>
          <IconButton icon={X} label="关闭译词卡片" size="sm" onClick={onClose} />
        </div>

        <SegmentedControl
          value={targetLang}
          onChange={(nextLang) => {
            setTargetLang(nextLang);
            invalidatePendingAndStale();
          }}
          options={TARGET_OPTIONS}
          variant="groove"
          size="xs"
          block
          aria-label="目标翻译语言"
        />

        <form onSubmit={handleSubmit} className="space-y-2">
          <div className="space-y-1">
            <textarea
              rows={3}
              maxLength={800}
              value={sourceText}
              onChange={(e) => {
                setSourceText(e.target.value);
                invalidatePendingAndStale();
              }}
              onKeyDown={handleKeyDown}
              placeholder="粘贴或输入英文/日文/中文词句（Ctrl+Enter 翻译）…"
              aria-label="待翻译词句"
              className="w-full rounded-ctl border border-edge-strong bg-bg/75 px-2.5 py-2 text-xs leading-relaxed text-ink outline-none resize-y placeholder:text-muted/70 focus:border-accent"
            />
            <div className="flex justify-end text-[10px] font-mono tabular-nums text-muted">
              {sourceText.length} / 800
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              leading={Sparkles}
              loading={loading}
              disabled={!sourceText.trim()}
            >
              {loading ? '翻译中…' : '语境翻译'}
            </Button>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                leading={BookmarkPlus}
                disabled={!sourceText.trim() && !result}
                onClick={() => void handleSaveToMemo()}
                title="将当前词句或译文存入便签"
              >
                存便签
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                leading={ListPlus}
                disabled={!sourceText.trim() && !result}
                onClick={() => void handleSaveToTodo()}
                title="加入待办复习"
              >
                加待办
              </Button>
            </div>
          </div>
        </form>

        {error && (
          <div className="rounded-ctl border border-danger/55 bg-danger/10 p-2.5 space-y-2 text-[11px] leading-relaxed text-danger overflow-hidden">
            <p className="break-words [overflow-wrap:anywhere]">{error.text}</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {error.needsAiConfig && onOpenSettings && (
                <Button
                  variant="outline"
                  size="xs"
                  leading={Settings2}
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                >
                  前往配置 AI 中转站 / 模型
                </Button>
              )}
              {error.retryable && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => void runTranslate()}
                >
                  重试翻译
                </Button>
              )}
            </div>
          </div>
        )}

        {result && (
          <div className="rounded-ctl border border-edge bg-bg/80 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[10px] text-muted">
              <span className="px-1.5 py-0.5 rounded bg-selected text-accent-ink">
                {result.detectedLang}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono tabular-nums">{result.latencyMs}ms</span>
                <IconButton
                  icon={copied ? Check : Copy}
                  label={copied ? '已复制译文' : '复制译文'}
                  size="sm"
                  onClick={() => void handleCopy()}
                />
              </div>
            </div>

            <p className="font-serif text-[13.5px] leading-relaxed text-ink select-text">
              {result.translation}
            </p>

            {result.reading && (
              <p className="text-[11px] font-mono text-muted select-text">{result.reading}</p>
            )}

            {result.nuances.length > 0 && (
              <ul className="space-y-1 pt-1 border-t border-edge/70 text-[11px] text-muted">
                {result.nuances.map((item, idx) => (
                  <li key={idx} className="leading-snug">
                    · {item}
                  </li>
                ))}
              </ul>
            )}

            {result.example && (
              <p className="rounded border border-edge/70 bg-surface/60 px-2 py-1.5 text-[11px] leading-relaxed text-ink/90 select-text">
                {result.example}
              </p>
            )}
          </div>
        )}

        {feedback && (
          <p
            className={cn(
              'rounded-ctl border border-accent/55 bg-selected px-2.5 py-1 text-[10.5px] text-ink',
            )}
          >
            {feedback}
          </p>
        )}
      </Surface>
    </>
  );
}

export default QuickTranslateModal;
