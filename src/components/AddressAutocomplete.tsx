import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { MapPin, Loader2 } from "lucide-react";

export interface AddressSuggestion {
  display_name: string;
  lat: number;
  lng: number;
  short_label: string;
}

interface AddressAutocompleteProps {
  onSelect: (s: AddressSuggestion | null) => void;
  selected: AddressSuggestion | null;
  placeholder?: string;
  autoFocus?: boolean;
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    street?: string;
    housenumber?: string;
    postcode?: string;
    city?: string;
    district?: string;
    locality?: string;
    county?: string;
    state?: string;
    country?: string;
    type?: string;
    osm_value?: string;
  };
}

const buildShortLabel = (f: PhotonFeature): string => {
  const p = f.properties;
  const name = p.name || "";
  const district = p.district || p.locality || "";
  const city = p.city || p.county || "";

  const parts: string[] = [];
  if (name) parts.push(name);
  if (district && district !== name) parts.push(district);
  if (city && city !== district && city !== name) parts.push(city);

  return parts.length > 0 ? parts.join(", ") : (p.country || "");
};

const buildDisplayName = (f: PhotonFeature): string => {
  const p = f.properties;
  const parts = [
    p.name,
    [p.housenumber, p.street].filter(Boolean).join(" "),
    p.district,
    p.city,
    p.postcode,
    p.state,
    p.country,
  ].filter((x) => x && x.length > 0);
  // dedupe consecutive duplicates
  return Array.from(new Set(parts)).join(", ");
};

const AddressAutocomplete = ({ onSelect, selected, placeholder, autoFocus }: AddressAutocompleteProps) => {
  const [query, setQuery] = useState(selected?.short_label || "");
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const lastValidRef = useRef<string>(selected?.short_label || "");
  const requestIdRef = useRef(0);

  // Sync internal query when `selected` is changed externally (e.g. via geolocation)
  useEffect(() => {
    if (selected && selected.short_label !== lastValidRef.current) {
      setQuery(selected.short_label);
      lastValidRef.current = selected.short_label;
      setOpen(false);
      setSuggestions([]);
    }
  }, [selected]);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    if (trimmed === lastValidRef.current) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const myId = ++requestIdRef.current;

    debounceRef.current = window.setTimeout(async () => {
      try {
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const res = await fetch(
          `${supabaseUrl}/functions/v1/geocode-search?q=${encodeURIComponent(trimmed)}&limit=8&lang=it`
        );
        const data = (await res.json()) as { features: PhotonFeature[] };
        if (myId !== requestIdRef.current) return;
        const mapped: AddressSuggestion[] = (data.features || []).map((f) => ({
          display_name: buildDisplayName(f),
          lat: f.geometry.coordinates[1],
          lng: f.geometry.coordinates[0],
          short_label: buildShortLabel(f),
        })).filter((s) => s.short_label);
        setSuggestions(mapped);
        setOpen(true);
      } catch {
        if (myId === requestIdRef.current) setSuggestions([]);
      } finally {
        if (myId === requestIdRef.current) setLoading(false);
      }
    }, 250);

    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query]);

  const handlePick = (s: AddressSuggestion) => {
    setQuery(s.short_label);
    lastValidRef.current = s.short_label;
    setOpen(false);
    setSuggestions([]);
    onSelect(s);
  };

  return (
    <div className="relative">
      <Input
        aria-label={placeholder || "Inizia a digitare città o indirizzo..."}
        placeholder={placeholder || "Inizia a digitare città o indirizzo..."}
        value={query}
        maxLength={120}
        autoFocus={autoFocus}
        onChange={(e) => {
          const v = e.target.value;
          setQuery(v);
          if (v !== lastValidRef.current) {
            onSelect(null);
            lastValidRef.current = "";
          }
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 200)}
      />
      {open && query.trim().length >= 2 && (
        <div className="absolute z-50 mt-1 w-full bg-popover border border-border rounded-md shadow-lg max-h-64 overflow-y-auto">
          {loading && (
            <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Ricerca...
            </div>
          )}
          {!loading && suggestions.length === 0 && (
            <div className="px-3 py-2 text-sm text-muted-foreground">Nessun risultato</div>
          )}
          {!loading &&
            suggestions.map((s, i) => (
              <button
                key={`${s.lat}-${s.lng}-${i}`}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handlePick(s)}
                className="w-full text-left px-3 py-2 hover:bg-accent flex items-start gap-2 border-b border-border last:border-0"
              >
                <MapPin className="w-3.5 h-3.5 mt-0.5 text-primary shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground truncate">{s.short_label}</div>
                  <div className="text-xs text-muted-foreground truncate">{s.display_name}</div>
                </div>
              </button>
            ))}
        </div>
      )}
    </div>
  );
};

export default AddressAutocomplete;
