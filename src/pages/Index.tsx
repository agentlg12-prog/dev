import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import ItemCard from "@/components/ItemCard";
import HowItWorks from "@/components/HowItWorks";
import FAQ from "@/components/FAQ";
import CategoryFilter from "@/components/CategoryFilter";
import LocationFilter from "@/components/LocationFilter";
import { useItems } from "@/hooks/useItems";
import { useI18n } from "@/i18n/I18nContext";
import { useState, useCallback, useMemo, useEffect, lazy, Suspense, useRef } from "react";

// Leaflet (+ react-leaflet) is heavy and only needed in map view, which is not
// the default. Lazy-load it so list-view visitors never download the map bundle.
const ItemsMap = lazy(() => import("@/components/ItemsMap"));
import { useLocation, Link } from "react-router-dom";
import { List, Map as MapIcon, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import AddressAutocomplete, { type AddressSuggestion } from "@/components/AddressAutocomplete";
import { scrollToSectionWithRetry } from "@/lib/scrollToSection";
import { useConsent } from "@/contexts/ConsentContext";
import { geolocationAllowed } from "@/lib/consent";

const FALLBACK_ITEMS = [
  { id: "00000000-0000-0000-0000-000000000001", title: "Sedia in legno", address: "2,3 km", image_url: "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop", category: "arredamento", latitude: 41.9028, longitude: 12.4964 },
  { id: "00000000-0000-0000-0000-000000000002", title: "Lampada da terra", address: "1,1 km", image_url: "https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=600&h=450&fit=crop", category: "arredamento", latitude: 41.9050, longitude: 12.4900 },
  { id: "00000000-0000-0000-0000-000000000003", title: "Tavolo da cucina", address: "4,7 km", image_url: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&h=450&fit=crop", category: "cucina", latitude: 41.8980, longitude: 12.5050 },
  { id: "00000000-0000-0000-0000-000000000004", title: "Scaffale vintage", address: "0,8 km", image_url: "https://images.unsplash.com/photo-1594620302200-9a762244a156?w=600&h=450&fit=crop", category: "arredamento", latitude: 41.9100, longitude: 12.4880 },
  { id: "00000000-0000-0000-0000-000000000005", title: "Set di piatti", address: "3,2 km", image_url: "https://images.unsplash.com/photo-1610701596007-11502861dcfa?w=600&h=450&fit=crop", category: "cucina", latitude: 41.8950, longitude: 12.4920 },
  { id: "00000000-0000-0000-0000-000000000006", title: "Bicicletta da città", address: "5,1 km", image_url: "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=600&h=450&fit=crop", category: "sport", latitude: 41.9150, longitude: 12.5000 },
];

const Index = () => {
  const { t } = useI18n();
  const { openPreferences } = useConsent();
  const location = useLocation();
  const [category, setCategory] = useState("all");
  const [radius, setRadius] = useState(10);
  const [locationLabel, setLocationLabel] = useState("");
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [view, setView] = useState<"list" | "map">("list");
  const [manualOpen, setManualOpen] = useState(false);
  const [manualSelected, setManualSelected] = useState<AddressSuggestion | null>(null);
  const [geoDenied, setGeoDenied] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Paginated query — server-side filtering by category + distance
  const {
    data,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
  } = useItems({
    category,
    userLat: userPos?.lat ?? null,
    userLng: userPos?.lng ?? null,
    radiusKm: userPos ? radius : null,
  });

  // Flatten all pages into a single list
  const allItems = useMemo(() => {
    if (!data) return [];
    return data.pages.flatMap((page) => page.items);
  }, [data]);

  const totalCount = data?.pages?.[0]?.total_count ?? 0;

  // Use fallback items when no real data is available
  const displayItems = allItems.length > 0 ? allItems : FALLBACK_ITEMS;

  // Infinite scroll: observe sentinel element
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const res = await fetch(
        `${supabaseUrl}/functions/v1/geocode-search?lat=${lat}&lon=${lng}&lang=it`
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
    if (!geolocationAllowed()) {
      openPreferences("geolocation");
      return;
    }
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
        setGeoDenied(false);
      },
      () => {
        setLocationLabel("");
        setGeoDenied(true);
        setManualOpen(true);
      }
    );
  }, [t, reverseGeocode, openPreferences]);

  const handleManualConfirm = () => {
    if (!manualSelected) return;
    setUserPos({ lat: manualSelected.lat, lng: manualSelected.lng });
    setLocationLabel(manualSelected.short_label);
    setManualOpen(false);
    setManualSelected(null);
    setGeoDenied(false);
  };

  // Prefetch geolocation silently on mount
  useEffect(() => {
    if (userPos) return;
    if (!geolocationAllowed()) return;
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setUserPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        const label = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
        setLocationLabel(label);
      },
      () => setGeoDenied(true),
      { timeout: 8000, maximumAge: 5 * 60 * 1000 }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMapViewClick = () => {
    if (!userPos && geoDenied) {
      toast.error(t("index.map_geo_required"));
      setManualOpen(true);
      return;
    }
    setView("map");
    if (!userPos) handleLocateMe();
  };

  useEffect(() => {
    const target = location.state?.scrollToSection;
    if (!target) return;

    requestAnimationFrame(() => {
      scrollToSectionWithRetry(target, { behavior: "auto", offset: 20 });
      window.history.replaceState({}, document.title);
    });
  }, [location.state]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-6xl mx-auto">
        <HeroSection />

        <section data-section="items" className="px-4 sm:px-6 pb-12 sm:pb-16">
          <div className="mb-6">
            <h3 className="text-2xl sm:text-3xl font-bold text-foreground py-0 my-[30px]">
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
                  onLocateMe={() => {
                    if (userPos) {
                      setManualOpen(true);
                    } else {
                      handleLocateMe();
                    }
                  }}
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
                  {t("view.list")}
                </button>
                <button
                  onClick={handleMapViewClick}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                    view === "map" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"
                  }`}
                  aria-pressed={view === "map"}
                >
                  <MapIcon className="w-4 h-4" />
                  {t("view.map")}
                </button>
              </div>
            </div>
          </div>

          {isLoading ? (
            <div className="text-center text-muted-foreground py-12">{t("items.loading")}</div>
          ) : view === "map" ? (
            <Suspense
              fallback={
                <div className="flex h-[60vh] items-center justify-center text-muted-foreground">
                  {t("items.loading")}
                </div>
              }
            >
              <ItemsMap
                items={displayItems.map((i: any) => ({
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
            </Suspense>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
                {displayItems.map((item: any, idx: number) => (
                  <ItemCard
                    key={item.id}
                    id={item.id}
                    title={item.title}
                    distance={item.address || item.distance_km != null ? `${item.distance_km} km` : t("items.near_you")}
                    imageUrl={item.image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop"}
                    userId={item.user_id}
                    createdAt={item.created_at}
                    index={idx}
                  />
                ))}
              </div>

              {/* Infinite scroll sentinel */}
              {allItems.length > 0 && (
                <div ref={sentinelRef} className="py-8 flex justify-center">
                  {isFetchingNextPage && (
                    <div className="text-muted-foreground text-sm">{t("items.loading")}</div>
                  )}
                  {!hasNextPage && allItems.length > 0 && (
                    <div className="text-muted-foreground text-sm">{t("items.no_more")}</div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <HowItWorks />
      <FAQ />

      <footer className="py-8 text-center text-sm text-muted-foreground border-t border-border space-y-3">
        <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <Link to="/privacy" className="hover:text-foreground transition-colors">
            {t("footer.privacy")}
          </Link>
          <Link to="/terms" className="hover:text-foreground transition-colors">
            {t("footer.terms")}
          </Link>
          <Link to="/dpia" className="hover:text-foreground transition-colors">
            DPIA
          </Link>
          <Link to="/moderazione-info" className="hover:text-foreground transition-colors">
            {t("footer.moderation")}
          </Link>
          <Link to="/impressum" className="hover:text-foreground transition-colors">
            Impressum
          </Link>
          <button
            type="button"
            onClick={() => openPreferences()}
            className="hover:text-foreground transition-colors"
          >
            {t("footer.consent")}
          </button>
        </nav>
        <p>{t("footer.copy")}</p>
      </footer>

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{userPos ? t("loc.change_title") : t("loc.dialog_title")}</DialogTitle>
            <DialogDescription>
              {userPos ? t("loc.change_desc") : t("loc.dialog_desc")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <AddressAutocomplete
              selected={manualSelected}
              onSelect={setManualSelected}
              placeholder={t("loc.dialog_placeholder")}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">
              {t("loc.dialog_hint")}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-start gap-2 text-primary"
              onClick={() => {
                setManualOpen(false);
                setManualSelected(null);
                handleLocateMe();
              }}
            >
              <MapPin className="w-4 h-4" />
              {t("loc.use_my_location")}
            </Button>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setManualOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleManualConfirm} disabled={!manualSelected}>
              {t("common.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Index;
