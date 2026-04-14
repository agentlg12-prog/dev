import { Button } from "@/components/ui/button";
import { Recycle } from "lucide-react";

const HeroSection = () => {
  return (
    <section className="py-12 sm:py-20 text-center px-4">
      <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-accent text-accent-foreground rounded-full text-sm font-medium mb-6">
        <Recycle className="w-4 h-4" />
        La tua spazzatura è il tesoro di qualcuno
      </div>
      <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground mb-6 leading-tight">
        Reclama.<br />
        Ritira.<br />
        <span className="text-primary">Così semplice.</span>
      </h2>
      <p className="text-lg sm:text-xl text-muted-foreground max-w-xl mx-auto mb-10">
        Paga un gettone da €0,99, reclama l'oggetto, ritiralo entro 3 giorni. Niente chat infinite.
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Button variant="hero" size="lg" className="rounded-lg px-8 py-3.5">
          Esplora oggetti
        </Button>
        <Button variant="hero-outline" size="lg" className="rounded-lg px-8 py-3.5">
          Pubblica un oggetto
        </Button>
      </div>
    </section>
  );
};

export default HeroSection;
