import { Button } from "@/components/ui/button";
import { Plus, Search, Menu, X } from "lucide-react";
import { useState } from "react";

const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="border-b border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-5 flex justify-between items-center">
        <h1 className="text-xl sm:text-2xl font-bold text-foreground">
          TOKEN<span className="text-primary">.</span>
        </h1>

        {/* Desktop nav */}
        <nav className="hidden sm:flex items-center gap-6">
          <a href="#" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5">
            <Search className="w-4 h-4" />
            Esplora
          </a>
          <a href="#" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5">
            <Plus className="w-4 h-4" />
            Pubblica
          </a>
          <Button size="default" className="rounded-lg">Accedi</Button>
        </nav>

        {/* Mobile hamburger */}
        <button
          className="sm:hidden p-2 text-foreground"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="sm:hidden border-t border-border px-4 py-4 flex flex-col gap-3 bg-background">
          <a href="#" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
            <Search className="w-4 h-4" />
            Esplora
          </a>
          <a href="#" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
            <Plus className="w-4 h-4" />
            Pubblica
          </a>
          <Button className="rounded-lg w-full">Accedi</Button>
        </div>
      )}
    </header>
  );
};

export default Header;
