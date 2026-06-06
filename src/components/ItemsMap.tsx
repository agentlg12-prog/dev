import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useNavigate } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { geolocationAllowed } from "@/lib/consent";

const DefaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const userIcon = L.divIcon({
  className: "user-location-marker",
  html: `<div style="width:18px;height:18px;border-radius:50%;background:hsl(var(--primary));border:3px solid white;box-shadow:0 0 0 2px hsl(var(--primary));"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

interface MapItem {
  id: string;
  title: string;
  latitude: number | null;
  longitude: number | null;
  image_url: string | null;
  address: string | null;
}

interface ItemsMapProps {
  items: MapItem[];
  userPosition: { lat: number; lng: number } | null;
  radiusKm: number;
  onUserPositionChange?: (pos: { lat: number; lng: number }) => void;
}

const ItemsMap = ({ items, userPosition, radiusKm, onUserPositionChange }: ItemsMapProps) => {
  const navigate = useNavigate();
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const geocodeCacheRef = useRef<Record<string, { lat: number; lng: number }>>({});
  const [resolvedItems, setResolvedItems] = useState<MapItem[]>(items);
  const [askLocationOpen, setAskLocationOpen] = useState(false);
  const [manualAddress, setManualAddress] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualLoading, setManualLoading] = useState(false);
  const askedRef = useRef(false);

  const center: [number, number] = userPosition
    ? [userPosition.lat, userPosition.lng]
    : [41.9028, 12.4964];

  useEffect(() => {
    let cancelled = false;

    const resolveItems = async () => {
      const nextItems = await Promise.all(
        items.map(async (item) => {
          if (item.latitude != null && item.longitude != null) return item;
          if (!item.address) return item;

          const cacheKey = `${item.id}:${item.address}`;
          const cached = geocodeCacheRef.current[cacheKey];
          if (cached) {
            return { ...item, latitude: cached.lat, longitude: cached.lng };
          }

          try {
            const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
            const response = await fetch(
              `${supabaseUrl}/functions/v1/geocode-search?q=${encodeURIComponent(item.address)}&limit=1&lang=it`
            );

            if (!response.ok) return item;

            const json = await response.json();
            const f = json?.features?.[0];
            if (!f) return item;

            // Photon GeoJSON: coordinates are [lon, lat].
            const coords = { lat: Number(f.geometry.coordinates[1]), lng: Number(f.geometry.coordinates[0]) };
            geocodeCacheRef.current[cacheKey] = coords;

            return {
              ...item,
              latitude: coords.lat,
              longitude: coords.lng,
            };
          } catch {
            return item;
          }
        })
      );

      if (!cancelled) {
        setResolvedItems(nextItems);
      }
    };

    void resolveItems();

    return () => {
      cancelled = true;
    };
  }, [items]);

  const validItems = useMemo(
    () => resolvedItems.filter((item) => item.latitude != null && item.longitude != null),
    [resolvedItems]
  );

  useEffect(() => {
    if (userPosition || !onUserPositionChange) return;
    if (askedRef.current) return;
    askedRef.current = true;

    // ePrivacy: only read the device location with prior consent; otherwise fall
    // back to the manual address dialog instead of the native permission prompt.
    if (!geolocationAllowed() || !("geolocation" in navigator)) {
      setAskLocationOpen(true);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => onUserPositionChange({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setAskLocationOpen(true)
    );
  }, [userPosition, onUserPositionChange]);

  const handleManualSubmit = async () => {
    if (!manualAddress.trim() || !onUserPositionChange) return;
    setManualLoading(true);
    setManualError(null);
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const res = await fetch(
        `${supabaseUrl}/functions/v1/geocode-search?q=${encodeURIComponent(manualAddress)}&limit=1&lang=it`
      );
      const json = await res.json();
      const f = json?.features?.[0];
      if (!f) {
        setManualError("Indirizzo non trovato. Riprova.");
        return;
      }
      // Photon GeoJSON: coordinates are [lon, lat].
      onUserPositionChange({ lat: Number(f.geometry.coordinates[1]), lng: Number(f.geometry.coordinates[0]) });
      setAskLocationOpen(false);
      setManualAddress("");
    } catch {
      setManualError("Errore nella ricerca. Riprova.");
    } finally {
      setManualLoading(false);
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      zoomControl: true,
      scrollWheelZoom: true,
    }).setView(center, userPosition ? 13 : 6);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    mapRef.current = map;
    layerGroupRef.current = L.layerGroup().addTo(map);

    return () => {
      layerGroupRef.current?.clearLayers();
      layerGroupRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [center, userPosition]);

  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = layerGroupRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    const bounds: L.LatLngTuple[] = [];

    if (userPosition) {
      const userLatLng: L.LatLngExpression = [userPosition.lat, userPosition.lng];
      bounds.push(userLatLng);

      L.marker(userLatLng, { icon: userIcon })
        .bindPopup(t("loc.your_position"))
        .addTo(layerGroup);

      L.circle(userLatLng, {
        radius: radiusKm * 1000,
        color: "hsl(var(--primary))",
        fillColor: "hsl(var(--primary))",
        fillOpacity: 0.08,
        weight: 1.5,
      }).addTo(layerGroup);
    }

    validItems.forEach((item) => {
      const latLng: L.LatLngExpression = [item.latitude!, item.longitude!];
      bounds.push(latLng);

      const marker = L.marker(latLng, { icon: DefaultIcon }).addTo(layerGroup);

      const popupHtml = `
        <div style="min-width:180px;display:flex;flex-direction:column;gap:8px;">
          ${item.image_url ? `<img src="${item.image_url}" alt="${item.title}" style="width:100%;height:96px;object-fit:cover;border-radius:8px;" />` : ""}
          <div style="font-weight:600;font-size:14px;color:hsl(var(--foreground));">${item.title}</div>
          ${item.address ? `<div style="font-size:12px;color:hsl(var(--muted-foreground));">${item.address}</div>` : ""}
          <button data-item-id="${item.id}" style="width:100%;background:hsl(var(--primary));color:hsl(var(--primary-foreground));border:none;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:600;cursor:pointer;">Vedi oggetto</button>
        </div>
      `;

      marker.bindPopup(popupHtml);
      marker.on("popupopen", () => {
        const button = document.querySelector(`button[data-item-id="${item.id}"]`);
        button?.addEventListener("click", () => navigate(`/item/${item.id}`), { once: true });
      });
    });

    if (userPosition) {
      // Center on user and fit the selected radius circle
      const userLatLng = L.latLng(userPosition.lat, userPosition.lng);
      const circleBounds = userLatLng.toBounds(radiusKm * 2 * 1000);
      map.fitBounds(circleBounds, { padding: [16, 16] });
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [32, 32] });
    } else if (bounds.length === 1) {
      map.setView(bounds[0] as L.LatLngExpression, 13);
    } else {
      map.setView(center, 6);
    }

    window.setTimeout(() => map.invalidateSize(), 0);
  }, [validItems, userPosition, radiusKm, center, navigate, t]);

  return (
    <>
      <div ref={containerRef} className="relative z-0 w-full h-[60vh] sm:h-[70vh] rounded-xl overflow-hidden border border-border" />
      <Dialog open={askLocationOpen} onOpenChange={setAskLocationOpen}>
        <DialogContent className="z-[1000]">
          <DialogHeader>
            <DialogTitle>Inserisci la tua posizione</DialogTitle>
            <DialogDescription>
              Non siamo riusciti a rilevare automaticamente la tua posizione. Inserisci un indirizzo, una città o un CAP per centrare la mappa, oppure annulla.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Input
              aria-label="Indirizzo"
              placeholder="Es. Via Roma 1, Milano"
              value={manualAddress}
              onChange={(e) => setManualAddress(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleManualSubmit()}
              autoFocus
            />
            {manualError && <p className="text-sm text-destructive">{manualError}</p>}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAskLocationOpen(false)}>
              Annulla
            </Button>
            <Button onClick={handleManualSubmit} disabled={manualLoading || !manualAddress.trim()}>
              {manualLoading ? "Ricerca..." : "Conferma"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default ItemsMap;
