import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import ItemCard from "@/components/ItemCard";
import HowItWorks from "@/components/HowItWorks";
import FAQ from "@/components/FAQ";
import CategoryFilter from "@/components/CategoryFilter";
import LocationFilter from "@/components/LocationFilter";
import CityLeaderboardStrip from "@/components/CityLeaderboardStrip";
import { useItems } from "@/hooks/useItems";
import { useI18n } from "@/i18n/I18nContext";
import { useState, useCallback, useMemo } from "react";

const FALLBACK_ITEMS = [
  { id: "1", title: "Sedia in legno", address: "2,3 km", image_url: "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop", category: "arredamento" },
  { id: "2", title: "Lampada da terra", address: "1,1 km", image_url: "https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=600&h=450&fit=crop", category: "arredamento" },
  { id: "3", title: "Tavolo da cucina", address: "4,7 km", image_url: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&h=450&fit=crop", category: "cucina" },
  { id: "4", title: "Scaffale vintage", address: "0,8 km", image_url: "https://images.unsplash.com/photo-1594620302200-9a762244a156?w=600&h=450&fit=crop", category: "arredamento" },
  { id: "5", title: "Set di piatti", address: "3,2 km", image_url: "https://images.unsplash.com/photo-1610701596007-11502861dcfa?w=600&h=450&fit=crop", category: "cucina" },
  { id: "6", title: "Bicicletta da città", address: "5,1 km", image_url: "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=600&h=450&fit=crop", category: "sport" },
];

const Index = () => {
  const { data: items, isLoading } = useItems();
  const { t } = useI18n();
  const [category, setCategory] = useState("all");
  const [radius, setRadius] = useState(10);
  const [locationLabel, setLocationLabel] = useState("");

  const displayItems = items && items.length > 0 ? items : FALLBACK_ITEMS;

  const filteredItems = useMemo(() => {
    if (category === "all") return displayItems;
    return displayItems.filter((item) => (item as any).category === category);
  }, [displayItems, category]);

  const handleLocateMe = useCallback(() => {
    if ("geolocation" in navigator) {
      setLocationLabel(t("items.loading"));
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&format=json&accept-language=it`
            );
            const data = await res.json();
            const addr = data.address;
            const label =
              addr?.suburb || addr?.neighbourhood || addr?.city_district ||
              addr?.city || addr?.town || addr?.village ||
              `${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`;
            setLocationLabel(label);
          } catch {
            setLocationLabel(`${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)}`);
          }
        },
        () => {
          setLocationLabel(t("loc.your_position"));
        }
      );
    }
  }, [t]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-6xl mx-auto">
        <HeroSection />
        <CityLeaderboardStrip />

        <section data-section="items" className="px-4 sm:px-6 pb-12 sm:pb-16">
          <h3 className="text-2xl sm:text-3xl font-bold text-foreground mb-6">
            {t("items.nearby")}
          </h3>

          <div className="mb-6 space-y-4">
            <CategoryFilter selected={category} onSelect={setCategory} />
            <LocationFilter
              radius={radius}
              onRadiusChange={setRadius}
              onLocateMe={handleLocateMe}
              locationLabel={locationLabel}
            />
          </div>

          {isLoading ? (
            <div className="text-center text-muted-foreground py-12">{t("items.loading")}</div>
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
    </div>
  );
};

export default Index;
