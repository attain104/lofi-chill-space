import { useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, Database, Download, Upload } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import {
  exportLocalBackup,
  getLocalDataCounts,
  importLocalBackup,
  parseAndValidateBackup,
  type ChillSpaceBackupPayload,
  type LocalDataCounts,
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
  const [pendingRestore, setPendingRestore] = useState<{
    filename: string;
    payload: ChillSpaceBackupPayload;
    currentCounts: LocalDataCounts;
  } | null>(null);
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
        text: `已导出 ${filename}（${payload.data.sessions.length} 条记录 · ${payload.data.todos.length} 条待办 · ${payload.data.diaries.length} 篇日记 · ${(payload.data.schedules ?? []).length} 条日程 · ${(payload.data.focusLogs ?? []).length} 条流水）`,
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

  const handleSelectBackupFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBackupBusy(true);
    setBackupNotice(null);
    setPendingRestore(null);
    try {
      const text = await file.text();
      const payload = parseAndValidateBackup(text);
      const currentCounts = await getLocalDataCounts();
      setPendingRestore({ filename: file.name, payload, currentCounts });
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '解析备份文件失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    const { payload } = pendingRestore;
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      // Clear stale in-memory session & timer buffers so they cannot overwrite restored DB
      sessionTracker.discardCurrentSession();
      useTimerStore.getState().resetTimer();
      useProductivityStore.getState().cancelPendingBuffers();
      const summary = await importLocalBackup(payload);

      if (payload.preferences?.spaceSettings) {
        updateSettings(payload.preferences.spaceSettings);
      }
      if (payload.preferences?.timerSettings) {
        updateTimerSettings(payload.preferences.timerSettings);
      }

      setPendingRestore(null);
      await onDataRestored();
      setBackupNotice({
        kind: 'ok',
        text: `已恢复 ${summary.sessionsCount} 条记录、${summary.todosCount} 条待办、${summary.memosCount} 条便签、${summary.diariesCount} 篇日记、${summary.schedulesCount} 条日程与 ${summary.focusLogsCount} 条流水`,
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
          void handleSelectBackupFile(e);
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

      {pendingRestore && (
        <div className="rounded-ctl border border-accent/65 bg-selected p-2.5 space-y-2 text-[11px]">
          <div className="flex items-center gap-1.5 font-medium text-ink">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-accent-ink" strokeWidth={1.75} />
            <span className="truncate">确认覆盖本地数据？({pendingRestore.filename})</span>
          </div>
          <div className="space-y-0.5 text-[10.5px] text-muted leading-relaxed">
            <div>
              当前本地：{pendingRestore.currentCounts.sessionsCount} 条记录 ·{' '}
              {pendingRestore.currentCounts.todosCount} 条待办 ·{' '}
              {pendingRestore.currentCounts.diariesCount} 篇日记 ·{' '}
              {pendingRestore.currentCounts.schedulesCount} 条日程
            </div>
            <div className="text-ink">
              备份内容：{pendingRestore.payload.data.sessions.length} 条记录 ·{' '}
              {pendingRestore.payload.data.todos.length} 条待办 ·{' '}
              {pendingRestore.payload.data.diaries.length} 篇日记 ·{' '}
              {(pendingRestore.payload.data.schedules ?? []).length} 条日程
            </div>
            <div>本机已配置的语音 / AI API Key 将保留不会被清空。</div>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <Button
              variant="ghost"
              size="xs"
              disabled={backupBusy}
              onClick={() => setPendingRestore(null)}
            >
              取消
            </Button>
            <Button
              variant="primary"
              size="xs"
              disabled={backupBusy}
              onClick={() => void handleConfirmRestore()}
            >
              确认覆盖恢复
            </Button>
          </div>
        </div>
      )}

      <p className="text-[10.5px] leading-relaxed text-muted">
        纯本地存储，备份含专注记录、待办、便签、日记、日程、专注流水、羁绊与成就（不含本地导入的大体积音频/壁纸）。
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
