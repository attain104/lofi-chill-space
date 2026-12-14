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
import { Button, cn } from '../ui';

interface BackupRestoreSectionProps {
  palette: ThemePalette;
  onDataRestored: () => Promise<void>;
}

export function BackupRestoreSection({
  palette,
  onDataRestored,
}: BackupRestoreSectionProps) {
  void palette;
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
    <div className="pt-3 border-t border-edge space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <Database className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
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
        <Button
          variant="outline"
          size="sm"
          block
          leading={Download}
          disabled={backupBusy}
          onClick={() => void handleExportBackup()}
        >
          导出 JSON
        </Button>
        <Button
          variant="outline"
          size="sm"
          block
          leading={Upload}
          disabled={backupBusy}
          onClick={() => importInputRef.current?.click()}
        >
          导入恢复
        </Button>
      </div>

      <p className="text-[10.5px] leading-relaxed text-muted">
        纯本地存储，备份含专注记录、待办、便签、日记、羁绊与成就（不含本地导入的大体积音频/壁纸）。
      </p>

      {backupNotice && (
        <p
          className={cn(
            'rounded-ctl border px-2.5 py-1.5 text-[11px] leading-relaxed',
            backupNotice.kind === 'ok'
              ? 'border-accent/60 bg-selected text-ink'
              : 'border-danger/60 bg-danger/10 text-danger',
          )}
        >
          {backupNotice.text}
        </p>
      )}
    </div>
  );
}
