import { MapPin } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { Slider } from "@/components/ui/slider";

interface LocationFilterProps {
  radius: number;
  onRadiusChange: (r: number) => void;
  onLocateMe: () => void;
  locationLabel: string;
  hasPosition: boolean;
}

const LocationFilter = ({ radius, onRadiusChange, onLocateMe, locationLabel, hasPosition }: LocationFilterProps) => {
  const { t } = useI18n();

  const label = hasPosition
    ? (locationLabel || t("loc.your_position"))
    : "Imposta la tua posizione";

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 w-full">
      <button
        onClick={onLocateMe}
        className="flex items-center gap-2 text-sm font-medium text-primary hover:text-primary/80 transition-colors self-start"
      >
        <MapPin className="w-4 h-4" />
        {label}
      </button>
      <div className="flex items-center gap-3 flex-1 w-full sm:max-w-xs min-w-0">
        <span className="text-sm text-muted-foreground whitespace-nowrap">
          {t("loc.radius")}:
        </span>
        <Slider
          value={[radius]}
          onValueChange={(v) => onRadiusChange(v[0])}
          min={1}
          max={50}
          step={1}
          className="flex-1 min-w-0"
        />
        <span className="text-sm font-medium text-foreground w-12 text-right">
          {radius} {t("loc.km")}
        </span>
      </div>
    </div>
  );
};

export default LocationFilter;
