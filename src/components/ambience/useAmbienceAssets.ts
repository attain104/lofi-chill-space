import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { deleteAmbienceAsset, listAmbienceAssetMetas, saveAmbienceAsset } from '../../db';
import { useAmbienceStore } from '../../store';
import type { AmbienceAssetMeta } from '../../types';

export function useAmbienceAssets() {
  const customImageAssetId = useAmbienceStore((s) => s.settings.customImageAssetId);
  const customAmbientAssetId = useAmbienceStore((s) => s.settings.customAmbientAssetId);
  const updateSettings = useAmbienceStore((s) => s.updateSettings);
  const refreshMusicTracks = useAmbienceStore((s) => s.refreshMusicTracks);
  const selectMusicTrack = useAmbienceStore((s) => s.selectMusicTrack);

  const [assets, setAssets] = useState<AmbienceAssetMeta[]>([]);

  const refreshAssets = useCallback(async () => {
    const metas = await listAmbienceAssetMetas();
    setAssets(metas);
    await refreshMusicTracks();
  }, [refreshMusicTracks]);

  useEffect(() => {
    void refreshAssets();
  }, [refreshAssets]);

  const handleUploadImage = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const id = crypto.randomUUID();
      await saveAmbienceAsset({
        id,
        kind: 'image',
        name: file.name,
        mimeType: file.type || 'image/jpeg',
        sizeBytes: file.size,
        blob: file,
        createdAt: Date.now(),
      });
      updateSettings({ customImageAssetId: id });
      await refreshAssets();
      e.target.value = '';
    },
    [updateSettings, refreshAssets],
  );

  const handleUploadAudio = useCallback(
    async (e: ChangeEvent<HTMLInputElement>, track: 'ambient' | 'music') => {
      const files = Array.from(e.target.files ?? []);
      if (files.length === 0) return;

      let firstId: string | null = null;
      const baseTs = Date.now();
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file) continue;
        const id = crypto.randomUUID();
        if (!firstId) firstId = id;
        await saveAmbienceAsset({
          id,
          kind: 'audio',
          track,
          name: file.name,
          mimeType: file.type || 'audio/mpeg',
          sizeBytes: file.size,
          blob: file,
          createdAt: baseTs + i,
        });
      }

      await refreshAssets();
      if (firstId) {
        if (track === 'ambient') {
          updateSettings({ customAmbientAssetId: firstId, ambientPlaying: true });
        } else {
          selectMusicTrack(firstId, true);
        }
      }
      e.target.value = '';
    },
    [refreshAssets, updateSettings, selectMusicTrack],
  );

  const handleDeleteAsset = useCallback(
    async (asset: AmbienceAssetMeta) => {
      await deleteAmbienceAsset(asset.id);
      if (customImageAssetId === asset.id) {
        updateSettings({ customImageAssetId: null });
      }
      if (customAmbientAssetId === asset.id) {
        updateSettings({ customAmbientAssetId: null });
      }
      await refreshAssets();
    },
    [customImageAssetId, customAmbientAssetId, updateSettings, refreshAssets],
  );

  const imageAssets = assets.filter((a) => a.kind === 'image');
  const ambientAssets = assets.filter((a) => a.kind === 'audio' && a.track === 'ambient');

  return {
    assets,
    imageAssets,
    ambientAssets,
    refreshAssets,
    handleUploadImage,
    handleUploadAudio,
    handleDeleteAsset,
  };
}
