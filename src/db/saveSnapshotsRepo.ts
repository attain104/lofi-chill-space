import type { SaveSnapshotKind, SaveSnapshotRecord } from '../types';
import {
  computeBackupChecksum,
  summarizeBackupPayload,
  type ChillSpaceBackupPayload,
} from './backup';
import { db } from './database';

export type SaveSnapshotMeta = Omit<SaveSnapshotRecord, 'payloadJson'>;

const MAX_SNAPSHOTS_PER_KIND: Record<SaveSnapshotKind, number> = {
  auto: 4,
  manual: 6,
  'pre-restore': 2,
};

function createSnapshotId(kind: SaveSnapshotKind, createdAt: number): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `${kind}-${createdAt}-${rand}`;
}

export async function saveLocalSnapshot(
  kind: SaveSnapshotKind,
  label: string,
  payload: ChillSpaceBackupPayload,
  options?: { deduplicateByChecksum?: boolean },
): Promise<{ record: SaveSnapshotMeta; deduplicated: boolean }> {
  const createdAt = payload.exportedAt || Date.now();
  const checksum =
    payload.checksum ||
    computeBackupChecksum({ data: payload.data, preferences: payload.preferences });
  const normalizedPayload: ChillSpaceBackupPayload = { ...payload, checksum };
  const payloadJson = JSON.stringify(normalizedPayload);
  const sizeBytes =
    typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(payloadJson).byteLength
      : payloadJson.length;
  const summary = summarizeBackupPayload(normalizedPayload);

  if (!db.saveSnapshots) {
    return {
      record: {
        id: createSnapshotId(kind, createdAt),
        kind,
        label,
        createdAt,
        checksum,
        sizeBytes,
        summary,
      },
      deduplicated: false,
    };
  }

  // Optional dedup for auto-snapshots: avoid filling rolling slots when data hasn't changed
  if (options?.deduplicateByChecksum) {
    const existing = await db.saveSnapshots.where('kind').equals(kind).toArray();
    existing.sort((a, b) => b.createdAt - a.createdAt);
    const latest = existing[0];
    if (latest && latest.checksum === checksum) {
      return {
        record: {
          id: latest.id,
          kind: latest.kind,
          label: latest.label,
          createdAt: latest.createdAt,
          checksum: latest.checksum,
          sizeBytes: latest.sizeBytes,
          summary: latest.summary,
        },
        deduplicated: true,
      };
    }
  }

  const record: SaveSnapshotRecord = {
    id: createSnapshotId(kind, createdAt),
    kind,
    label,
    createdAt,
    checksum,
    sizeBytes,
    summary,
    payloadJson,
  };

  await db.saveSnapshots.put(record);
  await pruneSnapshotsByKind(kind);

  const { payloadJson: _omitted, ...meta } = record;
  void _omitted;
  return { record: meta, deduplicated: false };
}

async function pruneSnapshotsByKind(kind: SaveSnapshotKind): Promise<void> {
  if (!db.saveSnapshots) return;
  const maxKeep = MAX_SNAPSHOTS_PER_KIND[kind] ?? 4;
  const items = await db.saveSnapshots.where('kind').equals(kind).toArray();
  if (items.length <= maxKeep) return;
  items.sort((a, b) => b.createdAt - a.createdAt);
  const staleIds = items.slice(maxKeep).map((item) => item.id);
  if (staleIds.length > 0) {
    await db.saveSnapshots.bulkDelete(staleIds);
  }
}

export async function listLocalSnapshots(): Promise<SaveSnapshotMeta[]> {
  if (!db.saveSnapshots) return [];
  const rows = await db.saveSnapshots.toArray();
  rows.sort((a, b) => b.createdAt - a.createdAt);
  return rows.map(({ payloadJson: _omitted, ...meta }) => {
    void _omitted;
    return meta;
  });
}

export async function getLocalSnapshotById(id: string): Promise<SaveSnapshotRecord | undefined> {
  if (!db.saveSnapshots) return undefined;
  return db.saveSnapshots.get(id);
}

export async function deleteLocalSnapshot(id: string): Promise<void> {
  if (!db.saveSnapshots) return;
  await db.saveSnapshots.delete(id);
}
