import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SaveSnapshotRecord } from '../types';
import { BACKUP_APP_ID, BACKUP_SCHEMA_VERSION, type ChillSpaceBackupPayload } from './backup';

const rows = vi.hoisted(() => new Map<string, SaveSnapshotRecord>());

vi.mock('./database', () => ({
  db: {
    saveSnapshots: {
      put: vi.fn(async (record: SaveSnapshotRecord) => {
        rows.set(record.id, record);
      }),
      get: vi.fn(async (id: string) => rows.get(id)),
      delete: vi.fn(async (id: string) => {
        rows.delete(id);
      }),
      bulkDelete: vi.fn(async (ids: string[]) => {
        for (const id of ids) rows.delete(id);
      }),
      toArray: vi.fn(async () => Array.from(rows.values())),
      where: vi.fn((field: string) => ({
        equals: (val: string) => ({
          toArray: async () =>
            Array.from(rows.values()).filter(
              (item) => (item as unknown as Record<string, unknown>)[field] === val,
            ),
        }),
      })),
    },
  },
}));

import {
  deleteLocalSnapshot,
  getLocalSnapshotById,
  listLocalSnapshots,
  saveLocalSnapshot,
} from './saveSnapshotsRepo';

function makePayload(exportedAt: number, todoCount: number): ChillSpaceBackupPayload {
  return {
    app: BACKUP_APP_ID,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    data: {
      sessions: [],
      todos: Array.from({ length: todoCount }, (_, idx) => ({
        id: `t-${idx}`,
        title: `Task ${idx}`,
        completed: false,
        focusSec: 0,
        createdAt: 500 + idx,
      })),
      memos: [],
      diaries: [],
      achievements: [],
      companion: null,
      schedules: [],
      focusLogs: [],
    },
  };
}

describe('saveSnapshotsRepo', () => {
  beforeEach(() => {
    rows.clear();
  });

  it('deduplicates unchanged auto-snapshots by checksum and prunes old slots cleanly', async () => {
    const p1 = makePayload(1000, 1);
    const first = await saveLocalSnapshot('auto', '自动存档', p1, { deduplicateByChecksum: true });
    expect(first.deduplicated).toBe(false);

    // Same content at later timestamp -> deduplicated without creating extra slot
    const p1Dup = makePayload(2000, 1);
    const second = await saveLocalSnapshot('auto', '自动存档', p1Dup, {
      deduplicateByChecksum: true,
    });
    expect(second.deduplicated).toBe(true);
    expect(second.record.id).toBe(first.record.id);

    // Create 5 distinct auto-snapshots -> capped at 4 newest
    for (let i = 2; i <= 6; i += 1) {
      await saveLocalSnapshot('auto', `自动存档 #${i}`, makePayload(i * 1000, i), {
        deduplicateByChecksum: true,
      });
    }
    const listed = await listLocalSnapshots();
    expect(listed.filter((s) => s.kind === 'auto')).toHaveLength(4);
    expect(listed[0]?.summary.todosCount).toBe(6);

    const fetched = await getLocalSnapshotById(listed[0]!.id);
    expect(fetched?.payloadJson).toContain('"todos"');

    await deleteLocalSnapshot(listed[0]!.id);
    expect(await getLocalSnapshotById(listed[0]!.id)).toBeUndefined();
  });
});
