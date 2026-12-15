import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Database,
  Download,
  FolderCog,
  FolderOpen,
  HardDrive,
  History,
  Pencil,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import {
  deleteLocalSnapshot,
  getLocalDataCounts,
  getLocalSnapshotById,
  listLocalSnapshots,
  parseAndValidateBackup,
  type ChillSpaceBackupPayload,
  type LocalDataCounts,
  type SaveSnapshotMeta,
} from '../../db';
import {
  buildCurrentBackupPayload,
  createRollingSnapshot,
  restoreBackupPayloadSafely,
} from '../../hooks/saveService';
import type { SaveSnapshotKind } from '../../types';
import { toLocalDateKey } from '../../utils/date';
import {
  getNativeSavesDirInfo,
  isDesktopRuntime,
  listNativeSaveSnapshots,
  openNativeSavesFolder,
  pickNativeSavesDir,
  readNativeSaveSnapshot,
  setNativeCustomSavesDir,
  type NativeSavesDirInfo,
  type NativeSaveSnapshotMeta,
} from '../../utils/desktopWindow';
import { Button, cn } from '../ui';

interface SaveFilePickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: string | Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

interface BackupRestoreSectionProps {
  palette: ThemePalette;
  onDataRestored: () => Promise<void>;
}

interface PendingRestoreState {
  sourceLabel: string;
  payload: ChillSpaceBackupPayload;
  currentCounts: LocalDataCounts;
  skipPreRestoreSnapshot?: boolean;
}

function formatSnapshotTime(epochMs: number): string {
  const d = new Date(epochMs);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${min}`;
}

function formatKindBadge(kind: SaveSnapshotKind): string {
  if (kind === 'pre-restore') return '回滚点';
  if (kind === 'manual') return '手动';
  return '自动';
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupRestoreSection({
  palette,
  onDataRestored,
}: BackupRestoreSectionProps) {
  void palette;
  const isDesktop = isDesktopRuntime();

  const [snapshots, setSnapshots] = useState<SaveSnapshotMeta[]>([]);
  const [diskSaves, setDiskSaves] = useState<NativeSaveSnapshotMeta[]>([]);
  const [savesDirInfo, setSavesDirInfo] = useState<NativeSavesDirInfo | null>(null);
  const [editingPath, setEditingPath] = useState(false);
  const [pathDraft, setPathDraft] = useState('');
  const [localCounts, setLocalCounts] = useState<LocalDataCounts | null>(null);
  const [showDiskList, setShowDiskList] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<PendingRestoreState | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const refreshSaveInventory = useCallback(async () => {
    const [snaps, counts, nativeList, dirInfo] = await Promise.all([
      listLocalSnapshots(),
      getLocalDataCounts(),
      isDesktop ? listNativeSaveSnapshots() : Promise.resolve([]),
      isDesktop ? getNativeSavesDirInfo() : Promise.resolve(null),
    ]);
    setSnapshots(snaps);
    setLocalCounts(counts);
    setDiskSaves(nativeList);
    setSavesDirInfo(dirInfo);
    if (dirInfo) {
      setPathDraft((prev) => (prev ? prev : dirInfo.currentDir));
    }
  }, [isDesktop]);

  useEffect(() => {
    void refreshSaveInventory();
  }, [refreshSaveInventory]);

  const handleCreateManualSnapshot = async () => {
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const res = await createRollingSnapshot('manual', '手动存档', {
        deduplicateByChecksum: false,
        mirrorDisk: true,
      });
      await refreshSaveInventory();
      if (isDesktop && (!res.syncedToDisk || !res.latestMirrored)) {
        setBackupNotice({
          kind: 'err',
          text: res.syncedToDisk
            ? `已创建本地与磁盘快照，但 ${res.diskError ?? '更新 latest.json 失败'}（可点击「立即存档」重试）`
            : `已创建应用内快照，但写入本地磁盘失败：${res.diskError ?? '请检查存档目录权限或空间'}`,
        });
      } else {
        setBackupNotice({
          kind: 'ok',
          text: res.syncedToDisk
            ? `已保存快照并同步到本地磁盘（${res.record.summary.sessionsCount} 条专注 · ${res.record.summary.todosCount} 条待办）`
            : `已创建本地存档快照（${res.record.summary.sessionsCount} 条专注 · ${res.record.summary.todosCount} 条待办）`,
        });
      }
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '创建存档快照失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleExportBackup = async () => {
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const payload = await buildCurrentBackupPayload();
      const json = JSON.stringify(payload, null, 2);
      const filename = `lofi-chill-space-save-${toLocalDateKey()}.json`;

      const pickerWin = window as SaveFilePickerWindow;
      if (typeof pickerWin.showSaveFilePicker === 'function') {
        try {
          const handle = await pickerWin.showSaveFilePicker({
            suggestedName: filename,
            types: [
              {
                description: 'Chill Space 存档文件 (JSON)',
                accept: { 'application/json': ['.json'] },
              },
            ],
          });
          const writable = await handle.createWritable();
          await writable.write(json);
          await writable.close();
          setBackupNotice({
            kind: 'ok',
            text: `已保存至指定位置（含完整性校验和 · ${payload.data.sessions.length} 条记录 · ${payload.data.todos.length} 条待办）`,
          });
          return;
        } catch (pickerErr) {
          if (pickerErr instanceof DOMException && pickerErr.name === 'AbortError') {
            return;
          }
          // Fall through to standard download if picker is blocked/unsupported in context
        }
      }

      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      setBackupNotice({
        kind: 'ok',
        text: `已导出 ${filename}（含完整性校验和 · ${payload.data.sessions.length} 条记录 · ${payload.data.todos.length} 条待办）`,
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
      setPendingRestore({ sourceLabel: file.name, payload, currentCounts });
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '解析备份文件失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleStageSnapshotRestore = async (snap: SaveSnapshotMeta) => {
    setBackupBusy(true);
    setBackupNotice(null);
    setPendingRestore(null);
    try {
      const full = await getLocalSnapshotById(snap.id);
      if (!full) {
        throw new Error('找不到该存档快照内容');
      }
      const payload = parseAndValidateBackup(full.payloadJson);
      const currentCounts = await getLocalDataCounts();
      setPendingRestore({
        sourceLabel: `${snap.label} (${formatSnapshotTime(snap.createdAt)})`,
        payload,
        currentCounts,
        skipPreRestoreSnapshot: snap.kind === 'pre-restore',
      });
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '读取快照失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleStageDiskRestore = async (filename: string) => {
    setBackupBusy(true);
    setBackupNotice(null);
    setPendingRestore(null);
    try {
      const raw = await readNativeSaveSnapshot(filename);
      if (!raw) {
        throw new Error(`无法读取磁盘存档 ${filename}`);
      }
      const payload = parseAndValidateBackup(raw);
      const currentCounts = await getLocalDataCounts();
      setPendingRestore({
        sourceLabel: `磁盘存档 · ${filename}`,
        payload,
        currentCounts,
      });
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '读取磁盘存档失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    setBackupBusy(true);
    try {
      await deleteLocalSnapshot(id);
      await refreshSaveInventory();
    } finally {
      setBackupBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    const { payload, skipPreRestoreSnapshot } = pendingRestore;
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const { summary, rollbackSnapshot, clearedCredentialKinds, diskWarning } =
        await restoreBackupPayloadSafely(payload, {
          skipPreRestoreSnapshot,
          onDataRestored,
        });
      setPendingRestore(null);
      await refreshSaveInventory();
      const baseText = rollbackSnapshot
        ? `已恢复 ${summary.sessionsCount} 条专注、${summary.todosCount} 条待办与 ${summary.diariesCount} 篇日记（已自动留存回滚点）`
        : `已回滚至 ${summary.sessionsCount} 条专注、${summary.todosCount} 条待办与 ${summary.diariesCount} 篇日记`;
      const credLabels = clearedCredentialKinds.map((k) => (k === 'ai' ? 'AI 对话' : '自定义语音'));
      const credNote =
        credLabels.length > 0
          ? `；检测到备份的${credLabels.join('与')}接口域名与本机不同，已自动清空原 API Key 防误发，请重新确认填写`
          : '';
      setBackupNotice({
        kind: diskWarning ? 'err' : 'ok',
        text: diskWarning ? `${baseText}${credNote}；${diskWarning}` : `${baseText}${credNote}`,
      });
    } catch (err) {
      setBackupNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : '恢复存档失败',
      });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleOpenDiskFolder = async () => {
    const dir = await openNativeSavesFolder();
    if (!dir) {
      setBackupNotice({ kind: 'err', text: '无法打开本地磁盘存档目录，请检查自定义路径是否可用' });
    }
  };

  const applyCustomSavesDir = async (nextPath: string | null) => {
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const res = await setNativeCustomSavesDir(nextPath);
      if (!res.ok) {
        setBackupNotice({ kind: 'err', text: res.error });
        return;
      }
      setSavesDirInfo(res.info);
      setPathDraft(res.info.currentDir);
      setEditingPath(false);
      // Immediately mirror a fresh snapshot into the newly selected directory so it is ready right away
      const snapRes = await createRollingSnapshot(
        'manual',
        res.info.isCustom ? '切换存档路径同步' : '恢复默认路径同步',
        {
          deduplicateByChecksum: false,
          mirrorDisk: true,
        },
      );
      await refreshSaveInventory();
      if (!snapRes.syncedToDisk || !snapRes.latestMirrored) {
        setBackupNotice({
          kind: 'err',
          text: res.info.isCustom
            ? `已切换存档目录至 ${res.info.currentDir}，但同步磁盘快照失败：${snapRes.diskError ?? '请检查权限后点击「立即存档」重试'}`
            : `已恢复默认存档目录，但同步磁盘快照失败：${snapRes.diskError ?? '请点击「立即存档」重试'}`,
        });
      } else {
        setBackupNotice({
          kind: 'ok',
          text: res.info.isCustom
            ? `已切换存档目录至 ${res.info.currentDir}，并同步最新快照`
            : '已恢复默认应用数据存档目录，并同步最新快照',
        });
      }
    } finally {
      setBackupBusy(false);
    }
  };

  const handlePickSavesFolder = async () => {
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const picked = await pickNativeSavesDir();
      if (!picked.ok) {
        setBackupNotice({ kind: 'err', text: picked.error });
        return;
      }
      if (!picked.path) return;
      await applyCustomSavesDir(picked.path);
    } finally {
      setBackupBusy(false);
    }
  };

  const latestPreRestore = snapshots.find((s) => s.kind === 'pre-restore') ?? null;
  const latestAutoSave = snapshots.find((s) => s.kind === 'auto') ?? snapshots[0] ?? null;
  const isLocalEmpty =
    localCounts !== null &&
    localCounts.sessionsCount === 0 &&
    localCounts.todosCount === 0 &&
    localCounts.memosCount === 0 &&
    localCounts.diariesCount === 0 &&
    localCounts.schedulesCount === 0 &&
    localCounts.focusLogsCount === 0;
  const latestDiskSave = diskSaves.find((f) => f.filename === 'latest.json') ?? diskSaves[0] ?? null;

  return (
    <div className="pt-3 border-t border-edge space-y-2.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted">
          <Database className="w-3.5 h-3.5 text-accent-ink" strokeWidth={1.75} />
          <span>本地存档与快照</span>
        </span>
        {latestAutoSave && (
          <span className="text-[10px] text-muted tabular-nums">
            {isDesktop ? '已同步磁盘 · ' : '最近 · '}
            {formatSnapshotTime(latestAutoSave.createdAt)}
          </span>
        )}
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

      {/* Desktop disk recovery prompt when local IndexedDB is empty but disk save exists */}
      {isDesktop && isLocalEmpty && latestDiskSave && (
        <div className="rounded-ctl border border-accent/65 bg-selected p-2.5 flex items-center justify-between gap-2 text-[11px]">
          <div className="min-w-0">
            <div className="font-medium text-ink">发现本地磁盘存档</div>
            <div className="text-[10px] text-muted truncate">
              {latestDiskSave.filename} · {formatSnapshotTime(latestDiskSave.modifiedAtMs)}
            </div>
          </div>
          <Button
            variant="primary"
            size="xs"
            disabled={backupBusy}
            onClick={() => void handleStageDiskRestore(latestDiskSave.filename)}
          >
            一键恢复
          </Button>
        </div>
      )}

      {/* Primary Save & Export Actions */}
      <div className="grid grid-cols-3 gap-1.5">
        <Button
          variant="tonal"
          size="xs"
          block
          leading={Save}
          disabled={backupBusy}
          onClick={() => void handleCreateManualSnapshot()}
        >
          立即存档
        </Button>
        <Button
          variant="outline"
          size="xs"
          block
          leading={Download}
          disabled={backupBusy}
          onClick={() => void handleExportBackup()}
        >
          导出 JSON
        </Button>
        <Button
          variant="outline"
          size="xs"
          block
          leading={Upload}
          disabled={backupBusy}
          onClick={() => importInputRef.current?.click()}
        >
          导入文件
        </Button>
      </div>

      {/* One-click rollback shortcut when a pre-restore safety point exists */}
      {latestPreRestore && !pendingRestore && (
        <Button
          variant="outline"
          size="xs"
          block
          leading={RotateCcw}
          disabled={backupBusy}
          onClick={() => void handleStageSnapshotRestore(latestPreRestore)}
        >
          撤销上次恢复（回滚至 {formatSnapshotTime(latestPreRestore.createdAt)}）
        </Button>
      )}

      {/* Confirm Restore Safety Card */}
      {pendingRestore && (
        <div className="rounded-ctl border border-accent/65 bg-selected p-2.5 space-y-2 text-[11px]">
          <div className="flex items-center gap-1.5 font-medium text-ink">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-accent-ink" strokeWidth={1.75} />
            <span className="truncate">确认恢复存档？({pendingRestore.sourceLabel})</span>
          </div>
          <div className="space-y-0.5 text-[10.5px] text-muted leading-relaxed">
            <div>
              当前本地：{pendingRestore.currentCounts.sessionsCount} 条专注 ·{' '}
              {pendingRestore.currentCounts.todosCount} 条待办 ·{' '}
              {pendingRestore.currentCounts.diariesCount} 篇日记 ·{' '}
              {pendingRestore.currentCounts.schedulesCount} 条日程
            </div>
            <div className="text-ink">
              目标存档：{pendingRestore.payload.data.sessions.length} 条专注 ·{' '}
              {pendingRestore.payload.data.todos.length} 条待办 ·{' '}
              {pendingRestore.payload.data.diaries.length} 篇日记 ·{' '}
              {(pendingRestore.payload.data.schedules ?? []).length} 条日程
            </div>
            <div>
              {pendingRestore.skipPreRestoreSnapshot
                ? '将直接回滚到该保护点；本机 API Key 不会被清空。'
                : '恢复前会自动生成「回滚点」可供撤销；本机 API Key 不会被清空。'}
            </div>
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
              确认恢复
            </Button>
          </div>
        </div>
      )}

      {/* Rolling Local Snapshots List */}
      {snapshots.length > 0 && (
        <div className="rounded-ctl border border-edge bg-bg/65 p-2 space-y-1.5">
          <div className="flex items-center justify-between text-[10.5px] text-muted">
            <span className="inline-flex items-center gap-1">
              <History className="w-3 h-3 text-accent-ink" strokeWidth={1.75} />
              <span>最近快照（自动滚动保留）</span>
            </span>
            <span>{snapshots.length} 个</span>
          </div>
          <div className="space-y-1 max-h-36 overflow-y-auto pr-0.5">
            {snapshots.slice(0, 5).map((snap) => (
              <div
                key={snap.id}
                className="flex items-center justify-between gap-1.5 rounded border border-edge/70 bg-surface/55 px-2 py-1 text-[10.5px]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="rounded bg-selected px-1 py-0.5 text-[9.5px] text-accent-ink shrink-0">
                      {formatKindBadge(snap.kind)}
                    </span>
                    <span className="text-ink truncate">{snap.label}</span>
                  </div>
                  <div className="text-[9.5px] text-muted tabular-nums truncate mt-0.5">
                    {formatSnapshotTime(snap.createdAt)} · {snap.summary.sessionsCount} 专注 ·{' '}
                    {snap.summary.todosCount} 待办
                    {snap.summary.bondLevel ? ` · Lv.${snap.summary.bondLevel}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={backupBusy}
                    onClick={() => void handleStageSnapshotRestore(snap)}
                  >
                    恢复
                  </Button>
                  <button
                    type="button"
                    aria-label={`删除快照 ${snap.label}`}
                    disabled={backupBusy}
                    onClick={() => void handleDeleteSnapshot(snap.id)}
                    className="w-6 h-6 rounded-ctl inline-flex items-center justify-center text-muted hover:text-danger hover:bg-hover transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Desktop Native Disk Save Path & Archive Bar */}
      {isDesktop && (
        <div className="rounded-ctl border border-edge bg-bg/65 p-2 space-y-2">
          <div className="flex items-center justify-between gap-1.5 text-[10.5px]">
            <span className="inline-flex items-center gap-1 text-muted">
              <FolderCog className="w-3 h-3 text-accent-ink" strokeWidth={1.75} />
              <span>磁盘存档目录</span>
            </span>
            <span className="rounded bg-selected px-1.5 py-0.5 text-[9.5px] text-accent-ink">
              {savesDirInfo?.isCustom ? '自定义路径' : '默认路径'}
            </span>
          </div>

          {editingPath ? (
            <div className="space-y-1.5">
              <input
                type="text"
                value={pathDraft}
                onChange={(e) => setPathDraft(e.target.value)}
                placeholder="例如 D:\OneDrive\ChillSpaceSaves"
                aria-label="自定义本地存档目录路径"
                className="w-full rounded-ctl border border-edge-strong bg-surface/65 px-2 py-1 text-[10.5px] font-mono text-ink outline-none placeholder:text-muted/70"
              />
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={backupBusy}
                  onClick={() => {
                    setEditingPath(false);
                    setPathDraft(savesDirInfo?.currentDir ?? '');
                  }}
                >
                  取消
                </Button>
                <Button
                  variant="primary"
                  size="xs"
                  leading={Check}
                  disabled={backupBusy || !pathDraft.trim()}
                  onClick={() => void applyCustomSavesDir(pathDraft.trim())}
                >
                  应用路径
                </Button>
              </div>
            </div>
          ) : (
            <div
              className="rounded border border-edge/70 bg-surface/50 px-2 py-1 font-mono text-[10px] text-ink/90 truncate"
              title={savesDirInfo?.currentDir ?? '读取中...'}
            >
              {savesDirInfo?.currentDir ?? '读取中...'}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1">
            <Button
              variant="outline"
              size="xs"
              leading={FolderCog}
              disabled={backupBusy}
              onClick={() => void handlePickSavesFolder()}
            >
              选择文件夹
            </Button>
            <Button
              variant="ghost"
              size="xs"
              leading={Pencil}
              disabled={backupBusy}
              onClick={() => {
                setPathDraft(savesDirInfo?.currentDir ?? '');
                setEditingPath((v) => !v);
              }}
            >
              手填路径
            </Button>
            {savesDirInfo?.isCustom && (
              <Button
                variant="ghost"
                size="xs"
                leading={RotateCcw}
                disabled={backupBusy}
                onClick={() => void applyCustomSavesDir(null)}
              >
                恢复默认
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-edge/60">
            <Button
              variant="ghost"
              size="xs"
              leading={HardDrive}
              onClick={() => setShowDiskList((v) => !v)}
            >
              磁盘归档（{diskSaves.length}）
            </Button>
            <Button
              variant="ghost"
              size="xs"
              leading={FolderOpen}
              onClick={() => void handleOpenDiskFolder()}
            >
              打开存档目录
            </Button>
          </div>
          {showDiskList && diskSaves.length > 0 && (
            <div className="rounded-ctl border border-edge bg-surface/40 p-1.5 space-y-1 max-h-28 overflow-y-auto">
              {diskSaves.slice(0, 6).map((file) => (
                <div
                  key={file.filename}
                  className="flex items-center justify-between gap-1.5 text-[10px] px-1.5 py-1 rounded border border-edge/60 bg-bg/60"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-ink truncate">{file.filename}</div>
                    <div className="text-muted tabular-nums">
                      {formatSnapshotTime(file.modifiedAtMs)} · {formatByteSize(file.sizeBytes)}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="xs"
                    disabled={backupBusy}
                    onClick={() => void handleStageDiskRestore(file.filename)}
                  >
                    读取
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <p className="text-[10.5px] leading-relaxed text-muted">
        {isDesktop
          ? '支持自由指定任意磁盘/同步盘目录（如 OneDrive/坚果云），自动原子写入最新快照；覆盖前自动留存回滚点且不导出私密 Key。'
          : '专注完成会自动留存滚动快照；导出 JSON 时支持自由选定保存路径（兼容浏览器），不含私密 API Key。'}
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
