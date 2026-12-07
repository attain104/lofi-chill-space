import { db } from './database';
import type { AmbienceAsset, AmbienceAssetKind, AmbienceAssetMeta } from '../types';

export async function saveAmbienceAsset(asset: AmbienceAsset): Promise<void> {
  await db.ambienceAssets.put(asset);
}

export async function getAmbienceAsset(id: string): Promise<AmbienceAsset | undefined> {
  return db.ambienceAssets.get(id);
}

export async function listAmbienceAssetMetas(
  kind?: AmbienceAssetKind,
): Promise<AmbienceAssetMeta[]> {
  const collection = kind
    ? db.ambienceAssets.where('kind').equals(kind)
    : db.ambienceAssets.orderBy('createdAt').reverse();

  const items = await collection.toArray();
  return items
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(({ blob: _blob, ...meta }) => meta);
}

export async function deleteAmbienceAsset(id: string): Promise<void> {
  await db.ambienceAssets.delete(id);
}
