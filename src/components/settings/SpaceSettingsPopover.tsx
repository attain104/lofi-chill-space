import { SlidersHorizontal } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import type { WeatherSnapshot } from '../../engines/weatherThemeEngine';
import { BackupRestoreSection } from './BackupRestoreSection';
import { ClockIdleSection } from './ClockIdleSection';
import { CompanionLampSection } from './CompanionLampSection';
import { ThemeWeatherSection } from './ThemeWeatherSection';
import { VoiceSettingsSection } from './VoiceSettingsSection';

export interface SpaceSettingsPopoverProps {
  palette: ThemePalette;
  weather: WeatherSnapshot | null;
  weatherLoading: boolean;
  weatherError: string | null;
  onRefreshWeather: (city: string) => void;
  onDataRestored: () => Promise<void>;
  onClose: () => void;
}

export function SpaceSettingsPopover({
  palette,
  weather,
  weatherLoading,
  weatherError,
  onRefreshWeather,
  onDataRestored,
  onClose,
}: SpaceSettingsPopoverProps) {
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="空间氛围与偏好设置"
        className="cs-panel-enter cs-washi-card fixed top-16 right-4 sm:right-6 z-40 w-80 max-w-[calc(100vw-2rem)] max-h-[calc(100vh-11rem)] overflow-y-auto rounded-2xl border p-5 backdrop-blur-xl space-y-4"
        style={{
          backgroundColor: `${palette.surface}f2`,
          borderColor: palette.border,
          color: palette.ink,
        }}
      >
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4" style={{ color: palette.accent }} />
          <h2 className="font-serif text-[15px] font-medium tracking-wider">空间与氛围设置</h2>
        </div>

        <ThemeWeatherSection
          palette={palette}
          weather={weather}
          weatherLoading={weatherLoading}
          weatherError={weatherError}
          onRefreshWeather={onRefreshWeather}
        />

        <CompanionLampSection palette={palette} />

        <VoiceSettingsSection palette={palette} />

        <ClockIdleSection palette={palette} />

        <BackupRestoreSection palette={palette} onDataRestored={onDataRestored} />
      </div>
    </>
  );
}

export default SpaceSettingsPopover;
