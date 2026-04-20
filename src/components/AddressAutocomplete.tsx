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

interface NominatimResult {
  display_name: string;
  lat: string;
  lon: string;
  name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    suburb?: string;
    neighbourhood?: string;
    city_district?: string;
    borough?: string;
    quarter?: string;
    county?: string;
    state?: string;
    country?: string;
    postcode?: string;
  };
}

const buildShortLabel = (r: NominatimResult): string => {
  const a = r.address || {};
  const city = a.city || a.town || a.village || a.municipality || a.county || "";
  const district =
    a.quarter || a.neighbourhood || a.suburb || a.city_district || a.borough || "";
  const poi = r.name && r.name !== city && r.name !== district ? r.name : "";

  const parts: string[] = [];
  if (poi) parts.push(poi);
  if (district && district !== poi) parts.push(district);
  if (city && city !== district && city !== poi) parts.push(city);

  if (parts.length > 0) return parts.join(", ");
  return r.display_name.split(",").slice(0, 2).join(",").trim();
};

const AddressAutocomplete = ({ onSelect, selected, placeholder, autoFocus }: AddressAutocompleteProps) => {
  const [query, setQuery] = useState(selected?.short_label || "");
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const lastValidRef = useRef<string>(selected?.short_label || "");
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setLoading(false);
      return;
    }

    // Don't search if query equals the last selected label
    if (trimmed === lastValidRef.current) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const myId = ++requestIdRef.current;

    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&q=${encodeURIComponent(trimmed)}`,
          { headers: { "Accept-Language": "it" } }
        );
        const data = (await res.json()) as NominatimResult[];
        if (myId !== requestIdRef.current) return; // stale
        const mapped: AddressSuggestion[] = data.map((r) => ({
          display_name: r.display_name,
          lat: Number(r.lat),
          lng: Number(r.lon),
          short_label: buildShortLabel(r),
        }));
        setSuggestions(mapped);
        setOpen(true);
      } catch {
        if (myId === requestIdRef.current) setSuggestions([]);
      } finally {
        if (myId === requestIdRef.current) setLoading(false);
      }
    }, 300);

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
