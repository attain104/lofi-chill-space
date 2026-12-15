import { SlidersHorizontal } from 'lucide-react';
import type { ThemePalette } from '../../config/themes';
import type { WeatherSnapshot } from '../../engines/weatherThemeEngine';
import { Surface } from '../ui';
import { AdvancedDeveloperSection } from './AdvancedDeveloperSection';
import { AiSettingsSection } from './AiSettingsSection';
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
  isDesktop?: boolean;
  onEnterPetMode?: () => void;
  onOpenRigDebug?: () => void;
  onRefreshWeather: (city: string) => void;
  onDataRestored: () => Promise<void>;
  onClose: () => void;
}

export function SpaceSettingsPopover({
  palette,
  weather,
  weatherLoading,
  weatherError,
  isDesktop = false,
  onEnterPetMode,
  onOpenRigDebug,
  onRefreshWeather,
  onDataRestored,
  onClose,
}: SpaceSettingsPopoverProps) {
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <Surface
        level="dialog"
        role="dialog"
        aria-label="空间氛围与偏好设置"
        className="cs-panel-enter fixed top-16 right-4 sm:right-6 z-40 w-[22.5rem] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-11rem)] overflow-y-auto p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-accent-ink" strokeWidth={1.75} />
          <h2 className="font-serif text-[15px] font-medium tracking-wider text-ink">
            空间与氛围设置
          </h2>
        </div>

        <ThemeWeatherSection
          palette={palette}
          weather={weather}
          weatherLoading={weatherLoading}
          weatherError={weatherError}
          onRefreshWeather={onRefreshWeather}
        />

        <CompanionLampSection palette={palette} />

        <VoiceSettingsSection palette={palette} mode="core" />

        <AiSettingsSection palette={palette} mode="core" />

        <ClockIdleSection
          mode="core"
          palette={palette}
          isDesktop={isDesktop}
          onEnterPetMode={onEnterPetMode}
        />

        <BackupRestoreSection palette={palette} onDataRestored={onDataRestored} />

        <AdvancedDeveloperSection palette={palette} onOpenRigDebug={onOpenRigDebug} />
      </Surface>
    </>
  );
}

export default SpaceSettingsPopover;
