import type { AmbienceAssetMeta, BuiltinLofiTrackId } from '../types';

export const BUILTIN_TRACK_PREFIX = 'builtin:';

export interface BuiltinLofiTrack {
  id: BuiltinLofiTrackId;
  trackId: string;
  title: string;
  subtitle: string;
  bpm: number;
  durationSec: number;
  /** Low-pass warmth cutoff in Hz */
  cutoffHz: number;
  /** Chord progression: array of MIDI note arrays (one chord per bar) */
  chords: number[][];
  /** Gentle pentatonic / lyrical melody offsets (MIDI) per 8th-note step, null = rest */
  melody: Array<number | null>;
  waveform: 'rhodes' | 'pad' | 'pluck';
  /** Optional minimum Bond Level required to unlock (legacy compat) */
  unlockLevel?: number;
  /** Optional milestone ID required to unlock */
  unlockMilestoneId?: string;
  /** Concise UI lock badge label (e.g. '6h' or '85h') */
  unlockLabel?: string;
}

export interface MusicTrackItem {
  id: string;
  kind: 'builtin' | 'custom';
  title: string;
  subtitle: string;
  durationSec: number | null;
  builtinId?: BuiltinLofiTrackId;
  assetId?: string;
  unlockLevel?: number;
  unlockMilestoneId?: string;
  unlockLabel?: string;
}

export const BUILTIN_LOFI_TRACKS: BuiltinLofiTrack[] = [
  {
    id: 'warm-rhodes',
    trackId: `${BUILTIN_TRACK_PREFIX}warm-rhodes`,
    title: '黄昏电钢 · Dusk Rhodes',
    subtitle: '72 BPM · 暖调 Rhodes 和弦',
    bpm: 72,
    durationSec: 160,
    cutoffHz: 1050,
    waveform: 'rhodes',
    // Fmaj7 -> Em7 -> Dm7 -> Cmaj7
    chords: [
      [53, 57, 60, 64, 69],
      [52, 55, 59, 62, 67],
      [50, 53, 57, 60, 65],
      [48, 52, 55, 59, 64],
    ],
    melody: [
      76, null, 72, null, 74, null, null, 72,
      71, null, null, 67, 69, null, null, null,
      72, null, 69, null, 71, null, 72, null,
      67, null, null, null, 64, null, null, null,
    ],
  },
  {
    id: 'rainy-jazz',
    trackId: `${BUILTIN_TRACK_PREFIX}rainy-jazz`,
    title: '雨窗爵士 · Rainy Jazz Loop',
    subtitle: '68 BPM · 咖啡馆微醺九和弦',
    bpm: 68,
    durationSec: 170,
    cutoffHz: 960,
    waveform: 'rhodes',
    // Dm9 -> G13 -> Cmaj9 -> A7sus4
    chords: [
      [50, 53, 57, 60, 64],
      [43, 53, 57, 59, 64],
      [48, 55, 59, 62, 64],
      [45, 52, 55, 57, 62],
    ],
    melody: [
      null, 74, null, 72, 69, null, null, 67,
      null, 71, 74, null, 72, null, null, null,
      76, null, 74, null, 71, null, 69, null,
      67, null, null, 69, null, null, null, null,
    ],
  },
  {
    id: 'midnight-tape',
    trackId: `${BUILTIN_TRACK_PREFIX}midnight-tape`,
    title: '深夜磁带 · Midnight Tape',
    subtitle: '64 BPM · 慢速复古磁带铺底',
    bpm: 64,
    durationSec: 180,
    cutoffHz: 820,
    waveform: 'pad',
    // Am7 -> Fmaj7 -> Cmaj7 -> G6
    chords: [
      [45, 52, 55, 60, 64],
      [41, 53, 57, 60, 64],
      [48, 52, 55, 59, 64],
      [43, 50, 55, 59, 64],
    ],
    melody: [
      72, null, null, null, 71, null, null, 69,
      67, null, null, null, null, null, 64, null,
      67, null, null, 69, 71, null, null, null,
      67, null, null, null, null, null, null, null,
    ],
  },
  {
    id: 'morning-matcha',
    trackId: `${BUILTIN_TRACK_PREFIX}morning-matcha`,
    title: '晨雾清茶 · Morning Matcha',
    subtitle: '76 BPM · 清透拨弦小品',
    bpm: 76,
    durationSec: 150,
    cutoffHz: 1280,
    waveform: 'pluck',
    // Gmaj7 -> F#m7 -> Em7 -> Dmaj9
    chords: [
      [43, 55, 59, 62, 66],
      [42, 54, 57, 61, 64],
      [40, 52, 55, 59, 62],
      [50, 54, 57, 61, 64],
    ],
    melody: [
      74, null, 78, null, 76, null, 74, null,
      73, null, null, 71, 69, null, null, null,
      71, null, 74, null, 76, null, 74, null,
      69, null, null, 66, null, null, null, null,
    ],
  },
  {
    id: 'starlit-ballad',
    trackId: `${BUILTIN_TRACK_PREFIX}starlit-ballad`,
    title: '星夜慢板 · Starlit Ballad',
    subtitle: '58 BPM · 6h 里程碑限定星空夜曲',
    bpm: 58,
    durationSec: 190,
    cutoffHz: 920,
    waveform: 'pad',
    unlockLevel: 3,
    unlockMilestoneId: 'm-06h',
    unlockLabel: '6h',
    // Am9 -> Fmaj9 -> Cmaj9 -> Em7
    chords: [
      [45, 52, 55, 59, 64],
      [41, 53, 57, 60, 67],
      [48, 55, 59, 62, 64],
      [40, 52, 55, 59, 62],
    ],
    melody: [
      76, null, null, 74, 72, null, null, null,
      71, null, 72, null, 74, null, null, null,
      79, null, null, 76, 74, null, 72, null,
      71, null, null, null, 67, null, null, null,
    ],
  },
  {
    id: 'autumn-twilight',
    trackId: `${BUILTIN_TRACK_PREFIX}autumn-twilight`,
    title: '秋暮余韵 · Autumn Twilight',
    subtitle: '62 BPM · 85h 百时前夜限定胶片电钢',
    bpm: 62,
    durationSec: 185,
    cutoffHz: 880,
    waveform: 'rhodes',
    unlockMilestoneId: 'm-85h',
    unlockLabel: '85h',
    // Ebmaj7 -> Dm7 -> Cm9 -> Bbmaj7 (warm cinematic nocturnal cadence)
    chords: [
      [51, 55, 58, 62, 67],
      [50, 53, 57, 60, 65],
      [48, 55, 58, 62, 67],
      [46, 53, 57, 62, 65],
    ],
    melody: [
      74, null, 72, null, 70, null, null, 67,
      69, null, null, 65, 67, null, null, null,
      70, null, 72, null, 74, null, 70, null,
      67, null, null, 65, null, null, null, null,
    ],
  },
];

export function isBuiltinTrackId(trackId: string | null | undefined): boolean {
  return Boolean(trackId && trackId.startsWith(BUILTIN_TRACK_PREFIX));
}

export function getBuiltinTrack(trackId: string | null | undefined): BuiltinLofiTrack | undefined {
  if (!trackId) return undefined;
  const rawId = trackId.startsWith(BUILTIN_TRACK_PREFIX)
    ? trackId.slice(BUILTIN_TRACK_PREFIX.length)
    : trackId;
  return BUILTIN_LOFI_TRACKS.find((t) => t.id === rawId);
}

function stripAudioExtension(filename: string): string {
  return filename.replace(/\.(mp3|wav|ogg|m4a|flac|aac|opus|webm)$/i, '');
}

export function buildMusicPlaylist(customAssets: AmbienceAssetMeta[]): MusicTrackItem[] {
  const builtins: MusicTrackItem[] = BUILTIN_LOFI_TRACKS.map((t) => ({
    id: t.trackId,
    kind: 'builtin',
    title: t.title,
    subtitle: t.subtitle,
    durationSec: t.durationSec,
    builtinId: t.id,
    unlockLevel: t.unlockLevel,
    unlockMilestoneId: t.unlockMilestoneId,
    unlockLabel: t.unlockLabel,
  }));

  const customs: MusicTrackItem[] = customAssets
    .filter((a) => a.kind === 'audio' && a.track === 'music')
    .map((a) => ({
      id: a.id,
      kind: 'custom',
      title: stripAudioExtension(a.name),
      subtitle: '本地导入曲目',
      durationSec: null,
      assetId: a.id,
    }));

  return [...builtins, ...customs];
}
