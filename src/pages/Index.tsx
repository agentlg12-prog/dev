import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import ItemCard from "@/components/ItemCard";
import HowItWorks from "@/components/HowItWorks";
import { useItems } from "@/hooks/useItems";

const FALLBACK_ITEMS = [
  { id: "1", title: "Sedia in legno", address: "2,3 km", image_url: "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop" },
  { id: "2", title: "Lampada da terra", address: "1,1 km", image_url: "https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=600&h=450&fit=crop" },
  { id: "3", title: "Tavolo da cucina", address: "4,7 km", image_url: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&h=450&fit=crop" },
  { id: "4", title: "Scaffale vintage", address: "0,8 km", image_url: "https://images.unsplash.com/photo-1594620302200-9a762244a156?w=600&h=450&fit=crop" },
  { id: "5", title: "Set di piatti", address: "3,2 km", image_url: "https://images.unsplash.com/photo-1610701596007-11502861dcfa?w=600&h=450&fit=crop" },
  { id: "6", title: "Bicicletta da città", address: "5,1 km", image_url: "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=600&h=450&fit=crop" },
];

const Index = () => {
  const { data: items, isLoading } = useItems();

  const displayItems = items && items.length > 0 ? items : FALLBACK_ITEMS;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-6xl mx-auto">
        <HeroSection />

        <section className="px-4 sm:px-6 pb-12 sm:pb-16">
          <h3 className="text-2xl sm:text-3xl font-bold text-foreground mb-8">
            Oggetti vicino a te
          </h3>
          {isLoading ? (
            <div className="text-center text-muted-foreground py-12">Caricamento...</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              {displayItems.map((item) => (
                <ItemCard
                  key={item.id}
                  title={item.title}
                  distance={item.address || "Vicino a te"}
                  imageUrl={item.image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop"}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      <HowItWorks />

      <footer className="py-8 text-center text-sm text-muted-foreground border-t border-border">
        <p>© 2026 TOKEN. Dai nuova vita ai tuoi oggetti.</p>
      </footer>
    </div>
  );
};

export default Index;
