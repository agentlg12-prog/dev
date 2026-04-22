import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import ItemCard from "@/components/ItemCard";
import HowItWorks from "@/components/HowItWorks";
import FAQ from "@/components/FAQ";
import CategoryFilter from "@/components/CategoryFilter";
import LocationFilter from "@/components/LocationFilter";
import ItemsMap from "@/components/ItemsMap";
import { useItems } from "@/hooks/useItems";
import { useI18n } from "@/i18n/I18nContext";
import { useState, useCallback, useMemo, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { List, Map as MapIcon } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import AddressAutocomplete, { type AddressSuggestion } from "@/components/AddressAutocomplete";

const FALLBACK_ITEMS = [
  { id: "1", title: "Sedia in legno", address: "2,3 km", image_url: "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop", category: "arredamento", latitude: 41.9028, longitude: 12.4964 },
  { id: "2", title: "Lampada da terra", address: "1,1 km", image_url: "https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=600&h=450&fit=crop", category: "arredamento", latitude: 41.9050, longitude: 12.4900 },
  { id: "3", title: "Tavolo da cucina", address: "4,7 km", image_url: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&h=450&fit=crop", category: "cucina", latitude: 41.8980, longitude: 12.5050 },
  { id: "4", title: "Scaffale vintage", address: "0,8 km", image_url: "https://images.unsplash.com/photo-1594620302200-9a762244a156?w=600&h=450&fit=crop", category: "arredamento", latitude: 41.9100, longitude: 12.4880 },
  { id: "5", title: "Set di piatti", address: "3,2 km", image_url: "https://images.unsplash.com/photo-1610701596007-11502861dcfa?w=600&h=450&fit=crop", category: "cucina", latitude: 41.8950, longitude: 12.4920 },
  { id: "6", title: "Bicicletta da città", address: "5,1 km", image_url: "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=600&h=450&fit=crop", category: "sport", latitude: 41.9150, longitude: 12.5000 },
];

// Haversine distance in km
const distanceKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const Index = () => {
  const { data: items, isLoading } = useItems();
  const { t } = useI18n();
  const location = useLocation();
  const [category, setCategory] = useState("all");
  const [radius, setRadius] = useState(10);
  const [locationLabel, setLocationLabel] = useState("");
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [view, setView] = useState<"list" | "map">("list");
  const [manualOpen, setManualOpen] = useState(false);
  const [manualSelected, setManualSelected] = useState<AddressSuggestion | null>(null);

  const displayItems = items && items.length > 0 ? items : FALLBACK_ITEMS;

  const filteredItems = useMemo(() => {
    let list: any[] = displayItems;
    if (category !== "all") list = list.filter((item) => item.category === category);
    if (userPos) {
      list = list.filter((item) => {
        if (item.latitude == null || item.longitude == null) return false;
        return distanceKm(userPos, { lat: item.latitude, lng: item.longitude }) <= radius;
      });
    }
    return list;
  }, [displayItems, category, userPos, radius]);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&accept-language=it`
      );
      const data = await res.json();
      const addr = data.address;
      return (
        addr?.suburb || addr?.neighbourhood || addr?.city_district ||
        addr?.city || addr?.town || addr?.village ||
        `${lat.toFixed(2)}, ${lng.toFixed(2)}`
      );
    } catch {
      return `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
    }
  }, []);

  const handleLocateMe = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setManualOpen(true);
      return;
    }
    setLocationLabel(t("items.loading"));
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setUserPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        const label = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
        setLocationLabel(label);
      },
      () => {
        setLocationLabel("");
        setManualOpen(true);
      }
    );
  }, [t, reverseGeocode]);

  const handleManualConfirm = () => {
    if (!manualSelected) return;
    setUserPos({ lat: manualSelected.lat, lng: manualSelected.lng });
    setLocationLabel(manualSelected.short_label);
    setManualOpen(false);
    setManualSelected(null);
  };

  useEffect(() => {
    if (location.state?.scrollToSection !== "token-banner") return;

    let attempts = 0;
    const maxAttempts = 24;

    const scrollToBanner = () => {
      const banner = document.querySelector('[data-section="token-banner"]');
      if (banner) {
        window.scrollTo({ top: 0, behavior: "auto" });
        requestAnimationFrame(() => {
          banner.scrollIntoView({ behavior: "smooth", block: "start" });
          window.history.replaceState({}, document.title);
        });
        return;
      }

      if (attempts < maxAttempts) {
        attempts += 1;
        window.setTimeout(scrollToBanner, 100);
      }
    };

    scrollToBanner();
  }, [location.state]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-6xl mx-auto">
        <HeroSection />

        <section data-section="items" className="px-4 sm:px-6 pb-12 sm:pb-16">
          <div className="mb-6">
            <h3 className="text-2xl sm:text-3xl font-bold text-foreground">
              {t("items.nearby")}
            </h3>
          </div>

          <div className="mb-6 space-y-4">
            <CategoryFilter selected={category} onSelect={setCategory} />
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex-1 min-w-0 w-full">
                <LocationFilter
                  radius={radius}
                  onRadiusChange={setRadius}
                  onLocateMe={handleLocateMe}
                  locationLabel={locationLabel}
                  hasPosition={!!userPos}
                />
              </div>
              <div className="inline-flex flex-row self-start sm:self-auto rounded-lg border border-border bg-secondary p-1 shrink-0">
                <button
                  onClick={() => setView("list")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    view === "list" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
                  aria-pressed={view === "list"}
                >
                  <List className="w-4 h-4" />
                  Lista
                </button>
                <button
                  onClick={() => setView("map")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    view === "map" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
                  aria-pressed={view === "map"}
                >
                  <MapIcon className="w-4 h-4" />
                  Mappa
                </button>
              </div>
            </div>
          </div>

          {isLoading ? (
            <div className="text-center text-muted-foreground py-12">{t("items.loading")}</div>
          ) : view === "map" ? (
            <ItemsMap
              items={filteredItems.map((i: any) => ({
                id: i.id,
                title: i.title,
                latitude: i.latitude ?? null,
                longitude: i.longitude ?? null,
                image_url: i.image_url ?? null,
                address: i.address ?? null,
              }))}
              userPosition={userPos}
              radiusKm={radius}
              onUserPositionChange={(pos) => {
                setUserPos(pos);
                void reverseGeocode(pos.lat, pos.lng).then(setLocationLabel);
              }}
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {filteredItems.map((item) => (
                <ItemCard
                  key={item.id}
                  id={item.id}
                  title={item.title}
                  distance={item.address || t("items.near_you")}
                  imageUrl={item.image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop"}
                  userId={(item as any).user_id}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      <HowItWorks />
      <FAQ />

      <footer className="py-8 text-center text-sm text-muted-foreground border-t border-border">
        <p>{t("footer.copy")}</p>
      </footer>

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Imposta la tua posizione</DialogTitle>
            <DialogDescription>
              Non siamo riusciti a rilevare automaticamente la tua posizione. Inserisci un indirizzo, una città o un CAP, oppure annulla.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <AddressAutocomplete
              selected={manualSelected}
              onSelect={setManualSelected}
              placeholder="Inizia a digitare città, quartiere o indirizzo..."
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              Seleziona un risultato dall'elenco per confermare la posizione.
            </p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setManualOpen(false)}>
              Annulla
            </Button>
            <Button onClick={handleManualConfirm} disabled={!manualSelected}>
              Conferma
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Index;
