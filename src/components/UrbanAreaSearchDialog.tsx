import { useI18n } from "@/i18n/I18nContext";
import { useMemo, useState } from "react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Check, Globe, MapPin, Navigation } from "lucide-react";
import { useUrbanAreas, type UrbanArea } from "@/hooks/useLeaderboard";
import { formatUrbanAreaName } from "@/lib/urbanAreaName";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentId: string;
  onSelect: (id: string) => void;
  onUseLocation: () => void | Promise<unknown>;
}

const UrbanAreaSearchDialog = ({ open, onOpenChange, currentId, onSelect, onUseLocation }: Props) => {
  const { data: urbanAreas = [] } = useUrbanAreas();
  const [locating, setLocating] = useState(false);
  const { t, locale } = useI18n();

  const grouped = useMemo(() => {
    const map = new Map<string, UrbanArea[]>();
    for (const ua of urbanAreas) {
      const arr = map.get(ua.country) || [];
      arr.push(ua);
      map.set(ua.country, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [urbanAreas]);

  const handleLocate = async () => {
    setLocating(true);
    await onUseLocation();
    setLocating(false);
    onOpenChange(false);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder={t("loc.city_placeholder")} />
      <CommandList>
        <CommandEmpty>Nessun risultato.</CommandEmpty>
        <CommandGroup>
          <CommandItem value="__geo__" onSelect={handleLocate} disabled={locating}>
            <Navigation className="w-4 h-4 mr-2 text-primary" />
            {locating ? t("items.loading") : t("loc.use_my_location")}
          </CommandItem>
          <CommandItem
            value="__all__ tutte"
            onSelect={() => {
              onSelect("all");
              onOpenChange(false);
            }}
          >
            <Globe className="w-4 h-4 mr-2 text-muted-foreground" />
            {t("leaderboard.all_countries")}
            {currentId === "all" && <Check className="w-4 h-4 ml-auto text-primary" />}
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        {grouped.map(([country, areas]) => (
          <CommandGroup key={country} heading={country}>
            {areas.map((ua) => (
              <CommandItem
                key={ua.id}
                value={`${ua.name} ${ua.country}`}
                onSelect={() => {
                  onSelect(ua.id);
                  onOpenChange(false);
                }}
              >
                <MapPin className="w-4 h-4 mr-2 text-muted-foreground" />
                {formatUrbanAreaName(ua.name, locale)}
                {currentId === ua.id && <Check className="w-4 h-4 ml-auto text-primary" />}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  );
};

export default UrbanAreaSearchDialog;