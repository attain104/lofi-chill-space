import { useEffect, useMemo, useRef, useState } from 'react';
import { CloudRain, Image as ImageIcon, Music } from 'lucide-react';
import { buildMusicPlaylist } from '../../config/lofiTracks';
import type { ThemePalette } from '../../config/themes';
import { useAmbienceStore, useBondStore } from '../../store';
import type { AmbienceTab } from '../../types/ui';
import { AmbientSoundTab } from './AmbientSoundTab';
import { LofiPlaylistTab } from './LofiPlaylistTab';
import { useAmbienceAssets } from './useAmbienceAssets';
import { WindowSceneTab } from './WindowSceneTab';

export type { AmbienceTab };

export interface AmbiencePopoverProps {
  palette: ThemePalette;
  initialTab?: AmbienceTab;
  onClose: () => void;
}

export function AmbiencePopover({
  palette,
  initialTab = 'ambient',
  onClose,
}: AmbiencePopoverProps) {
  const settings = useAmbienceStore((s) => s.settings);
  const customMusicTracks = useAmbienceStore((s) => s.customMusicTracks);
  const bondLevel = useBondStore((s) => s.progress.bondLevel);
  const updateSettings = useAmbienceStore((s) => s.updateSettings);
  const setPreset = useAmbienceStore((s) => s.setPreset);
  const toggleAmbientPlaying = useAmbienceStore((s) => s.toggleAmbientPlaying);
  const toggleMusicPlaying = useAmbienceStore((s) => s.toggleMusicPlaying);
  const selectMusicTrack = useAmbienceStore((s) => s.selectMusicTrack);
  const nextMusicTrack = useAmbienceStore((s) => s.nextMusicTrack);
  const prevMusicTrack = useAmbienceStore((s) => s.prevMusicTrack);
  const cycleMusicRepeatMode = useAmbienceStore((s) => s.cycleMusicRepeatMode);

  const [tab, setTab] = useState<AmbienceTab>(initialTab);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const ambientAudioInputRef = useRef<HTMLInputElement | null>(null);
  const musicAudioInputRef = useRef<HTMLInputElement | null>(null);

  const {
    imageAssets,
    ambientAssets,
    handleUploadImage,
    handleUploadAudio,
    handleDeleteAsset,
  } = useAmbienceAssets();

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const playlist = useMemo(
    () => buildMusicPlaylist(customMusicTracks),
    [customMusicTracks],
  );

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="声景、音乐与窗外风景"
        className="cs-panel-enter cs-washi-card fixed top-16 right-4 sm:right-6 z-40 w-[21.5rem] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-11rem)] flex flex-col rounded-2xl border backdrop-blur-xl overflow-hidden"
        style={{
          backgroundColor: `${palette.surface}f2`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        {/* Clean 3-tab Switcher (Ambient / Music / Window Scene) */}
        <div className="px-4 pt-4 pb-3 border-b" style={{ borderColor: palette.border }}>
          <div
            className="grid grid-cols-3 rounded-xl border p-0.5 text-xs"
            style={{ borderColor: palette.border, backgroundColor: palette.bg }}
            role="tablist"
          >
            {(
              [
                {
                  id: 'ambient',
                  label: '自然声景',
                  icon: CloudRain,
                  live: settings.ambientPlaying,
                },
                {
                  id: 'music',
                  label: 'Lo-Fi 音乐',
                  icon: Music,
                  live: settings.musicPlaying,
                },
                {
                  id: 'scene',
                  label: '窗外风景',
                  icon: ImageIcon,
                  live: false,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(item.id)}
                  className="relative inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-serif text-[11.5px] tracking-wide transition-colors"
                  style={{
                    backgroundColor: active ? palette.surface : 'transparent',
                    color: active ? palette.ink : palette.muted,
                    boxShadow: active ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
                  }}
                >
                  <Icon
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: active || item.live ? palette.accent : undefined }}
                  />
                  <span>{item.label}</span>
                  {item.live && (
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: palette.accent }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={ambientAudioInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            void handleUploadAudio(e, 'ambient');
          }}
        />
        <input
          ref={musicAudioInputRef}
          type="file"
          accept="audio/*"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleUploadAudio(e, 'music');
          }}
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void handleUploadImage(e);
          }}
        />

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {tab === 'ambient' && (
            <AmbientSoundTab
              settings={settings}
              ambientAssets={ambientAssets}
              palette={palette}
              onToggleAmbientPlaying={toggleAmbientPlaying}
              onUpdateSettings={updateSettings}
              onSelectPreset={setPreset}
              onUploadAmbient={() => ambientAudioInputRef.current?.click()}
              onDeleteAsset={(a) => {
                void handleDeleteAsset(a);
              }}
            />
          )}

          {tab === 'music' && (
            <LofiPlaylistTab
              playlist={playlist}
              customAssets={customMusicTracks}
              activeTrackId={settings.musicTrackId}
              musicPlaying={settings.musicPlaying}
              musicVolume={settings.musicVolume}
              repeatMode={settings.musicRepeatMode}
              palette={palette}
              onVolumeChange={(v) => updateSettings({ musicVolume: v })}
              onUpload={() => musicAudioInputRef.current?.click()}
              onSelect={(id) => selectMusicTrack(id, true)}
              onTogglePlayPause={toggleMusicPlaying}
              onPrev={prevMusicTrack}
              onNext={() => nextMusicTrack(false)}
              onCycleRepeat={cycleMusicRepeatMode}
              onDelete={(a) => {
                void handleDeleteAsset(a);
              }}
            />
          )}

          {tab === 'scene' && (
            <WindowSceneTab
              settings={settings}
              bondLevel={bondLevel}
              imageAssets={imageAssets}
              palette={palette}
              onUpdateSettings={updateSettings}
              onUploadImage={() => imageInputRef.current?.click()}
              onDeleteAsset={(a) => {
                void handleDeleteAsset(a);
              }}
            />
          )}
        </div>
      </div>
    </>
  );
}

export default AmbiencePopover;
