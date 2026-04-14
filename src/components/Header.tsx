import { Button } from "@/components/ui/button";
import { Plus, Search, Menu, X, LogOut } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";

const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleAuth = () => {
    if (user) {
      signOut();
    } else {
      navigate("/login");
    }
  };

  return (
    <header className="border-b border-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-5 flex justify-between items-center">
        <h1
          className="text-xl sm:text-2xl font-bold text-foreground cursor-pointer"
          onClick={() => navigate("/")}
        >
          TOKEN<span className="text-primary">.</span>
        </h1>

        <nav className="hidden sm:flex items-center gap-6">
          <a href="/" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5">
            <Search className="w-4 h-4" />
            Esplora
          </a>
          {user && (
            <a href="/publish" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5">
              <Plus className="w-4 h-4" />
              Pubblica
            </a>
          )}
          {user ? (
            <Button variant="ghost" size="sm" onClick={handleAuth} className="gap-1.5">
              <LogOut className="w-4 h-4" />
              Esci
            </Button>
          ) : (
            <Button size="default" className="rounded-lg" onClick={handleAuth}>Accedi</Button>
          )}
        </nav>

        <button className="sm:hidden p-2 text-foreground" onClick={() => setMenuOpen(!menuOpen)}>
          {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {menuOpen && (
        <div className="sm:hidden border-t border-border px-4 py-4 flex flex-col gap-3 bg-background">
          <a href="/" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
            <Search className="w-4 h-4" />
            Esplora
          </a>
          {user && (
            <a href="/publish" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
              <Plus className="w-4 h-4" />
              Pubblica
            </a>
          )}
          <Button className="rounded-lg w-full" onClick={handleAuth}>
            {user ? "Esci" : "Accedi"}
          </Button>
        </div>
      )}
    </header>
  );
};

export default Header;
