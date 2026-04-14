import Header from "@/components/Header";
import HeroSection from "@/components/HeroSection";
import ItemCard from "@/components/ItemCard";
import HowItWorks from "@/components/HowItWorks";

const MOCK_ITEMS = [
  { title: "Sedia in legno", distance: "2,3 km", imageUrl: "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop" },
  { title: "Lampada da terra", distance: "1,1 km", imageUrl: "https://images.unsplash.com/photo-1507473885765-e6ed057ab6fe?w=600&h=450&fit=crop" },
  { title: "Tavolo da cucina", distance: "4,7 km", imageUrl: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=600&h=450&fit=crop" },
  { title: "Scaffale vintage", distance: "0,8 km", imageUrl: "https://images.unsplash.com/photo-1594620302200-9a762244a156?w=600&h=450&fit=crop" },
  { title: "Set di piatti", distance: "3,2 km", imageUrl: "https://images.unsplash.com/photo-1610701596007-11502861dcfa?w=600&h=450&fit=crop" },
  { title: "Bicicletta da città", distance: "5,1 km", imageUrl: "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=600&h=450&fit=crop" },
];

const Index = () => {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-6xl mx-auto">
        <HeroSection />

        <section className="px-4 sm:px-6 pb-12 sm:pb-16">
          <h3 className="text-2xl sm:text-3xl font-bold text-foreground mb-8">
            Oggetti vicino a te
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {MOCK_ITEMS.map((item, i) => (
              <ItemCard key={i} {...item} />
            ))}
          </div>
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
