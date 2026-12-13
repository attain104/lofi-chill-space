import { useRef, useState, type ChangeEvent } from 'react';
import { Database, Download, Upload } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import {
  exportLocalBackup,
  importLocalBackup,
  parseAndValidateBackup,
} from '../../db';
import { sessionTracker } from '../../engines/sessionTracker';
import { useProductivityStore, useSpaceStore, useTimerStore } from '../../store';
import { toLocalDateKey } from '../../utils/date';

interface BackupRestoreSectionProps {
  palette: ThemePalette;
  onDataRestored: () => Promise<void>;
}

export function BackupRestoreSection({
  palette,
  onDataRestored,
}: BackupRestoreSectionProps) {
  const settings = useSpaceStore((s) => s.settings);
  const updateSettings = useSpaceStore((s) => s.updateSettings);
  const timerSettings = useTimerStore((s) => s.settings);
  const updateTimerSettings = useTimerStore((s) => s.updateSettings);

  const [backupNotice, setBackupNotice] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const prod = useProductivityStore.getState();
      await Promise.all([
        prod.flushFocus(),
        prod.flushMemos(),
        prod.flushDiaries(),
        sessionTracker.flush(true),
      ]);
      const payload = await exportLocalBackup({
        spaceSettings: settings,
        timerSettings,
      });
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const filename = `lofi-chill-space-backup-${toLocalDateKey()}.json`;

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      setBackupNotice({
        kind: 'ok',
        text: `已导出 ${filename}（${payload.data.sessions.length} 条记录 · ${payload.data.todos.length} 条待办 · ${payload.data.diaries.length} 篇日记）`,
      });
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '导出备份失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const text = await file.text();
      const payload = parseAndValidateBackup(text);
      useProductivityStore.getState().cancelPendingBuffers();
      const summary = await importLocalBackup(payload);

      if (payload.preferences?.spaceSettings) {
        updateSettings(payload.preferences.spaceSettings);
      }
      if (payload.preferences?.timerSettings) {
        updateTimerSettings(payload.preferences.timerSettings);
      }

      await onDataRestored();
      setBackupNotice({
        kind: 'ok',
        text: `已恢复 ${summary.sessionsCount} 条专注记录、${summary.todosCount} 条待办、${summary.memosCount} 条便签、${summary.diariesCount} 篇日记`,
      });
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '导入备份失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  return (
    <div className="pt-3 border-t space-y-2.5" style={{ borderColor: palette.border }}>
      <div className="flex items-center gap-1.5 text-xs" style={{ color: palette.muted }}>
        <Database className="w-3.5 h-3.5" style={{ color: palette.accent }} />
        <span>本地数据备份与迁移</span>
      </div>

      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          void handleImportBackup(e);
        }}
      />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={backupBusy}
          onClick={() => void handleExportBackup()}
          className="cs-tactile-press inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs hover:bg-black/5 disabled:opacity-50"
          style={{ borderColor: palette.border }}
        >
          <Download className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          导出 JSON
        </button>
        <button
          type="button"
          disabled={backupBusy}
          onClick={() => importInputRef.current?.click()}
          className="cs-tactile-press inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs hover:bg-black/5 disabled:opacity-50"
          style={{ borderColor: palette.border }}
        >
          <Upload className="w-3.5 h-3.5" style={{ color: palette.accent }} />
          导入恢复
        </button>
      </div>

      <p className="text-[10.5px] leading-relaxed" style={{ color: palette.muted }}>
        纯本地存储，备份含专注记录、待办、便签、日记、羁绊与成就（不含本地导入的大体积音频/壁纸）。
      </p>

      {backupNotice && (
        <p
          className="rounded-lg border px-2.5 py-1.5 text-[11px] leading-relaxed"
          style={{
            borderColor: backupNotice.kind === 'ok' ? palette.accent : '#c85b45',
            backgroundColor:
              backupNotice.kind === 'ok' ? `${palette.accent}14` : 'rgba(200, 91, 69, 0.12)',
            color: backupNotice.kind === 'ok' ? palette.ink : '#c85b45',
          }}
        >
          {backupNotice.text}
        </p>
      )}
    </div>
  );
}
