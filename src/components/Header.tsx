import { Button } from "@/components/ui/button";
import { Plus, Search, Menu, X, LogOut, Coins, HelpCircle, UserCircle, Trophy, Moon, Sun, Clock, Package } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useNavigate, Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import NotificationBell from "@/components/NotificationBell";
import { useMyProfile } from "@/hooks/useLeaderboard";
import { scrollToSection } from "@/lib/scrollToSection";
import UserAvatar from "@/components/UserAvatar";
import logoImg from "@/assets/logo.png";

const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { t } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { data: myProfile } = useMyProfile() as { data: any };
  const displayName = myProfile?.display_name || user?.email?.split("@")[0] || "";

  const handleExplore = () => {
    setMenuOpen(false);
    if (window.location.pathname !== "/") {
      navigate("/", { state: { scrollToSection: "token-banner" } });
    } else {
      scrollToSection("token-banner", { offset: 20 });
    }
  };

  const handleActivePickups = () => {
    setMenuOpen(false);
    navigate("/profile", { state: { scrollToSection: "active-pickups-section" } });
  };

  const handleMyItems = () => {
    setMenuOpen(false);
    navigate("/profile", { state: { tab: "items" } });
  };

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
        <div
          className="flex items-center gap-2 cursor-pointer"
          onClick={() => navigate("/")}
        >
          <img src={logoImg} alt="RE-TOKEN logo" width={32} height={32} className="w-8 h-8" />
          <h1 className="text-xl sm:text-2xl font-bold text-foreground whitespace-nowrap">
            RE-TOKEN<span className="text-primary">.</span>
          </h1>
        </div>

        <nav className="hidden md:flex items-center gap-3 lg:gap-4 text-sm lg:text-[15px]">
          <button onClick={handleExplore} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
            <Search className="w-4 h-4" />
            {t("nav.explore")}
          </button>
          <Link to="/publish" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
            <Plus className="w-4 h-4" />
            {t("nav.publish")}
          </Link>
          <Link to="/tokens" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
            <Coins className="w-4 h-4" />
            {t("nav.tokens")}
          </Link>
          <Link to="/leaderboard" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
            <Trophy className="w-4 h-4" />
            {t("nav.leaderboard")}
          </Link>
          {user && (
            <button onClick={handleActivePickups} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
              <Clock className="w-4 h-4" />
              {t("nav.active_pickups")}
            </button>
          )}
          {user && (
            <button onClick={handleMyItems} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
              <Package className="w-4 h-4" />
              {t("nav.my_items")}
            </button>
          )}
          <a href="#faq" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
            <HelpCircle className="w-4 h-4" />
            {t("nav.faq")}
          </a>
          <LanguageSwitcher />
          <button
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="text-muted-foreground hover:text-foreground p-1.5 rounded-md"
          >
            {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          {user && <NotificationBell />}
          {user ? (
            <Link to="/profile" className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
              <UserAvatar
                seed={displayName}
                src={myProfile?.avatar_url}
                className="w-6 h-6 rounded-md"
                alt=""
              />
              <span className="max-w-[100px] truncate">{displayName || t("nav.profile")}</span>
            </Link>
          ) : (
            <Button size="default" className="rounded-lg" onClick={handleAuth}>{t("nav.login")}</Button>
          )}
        </nav>

        <div className="md:hidden flex items-center gap-1">
          {user && <NotificationBell />}
          <button className="p-2 text-foreground" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="md:hidden border-t border-border px-4 py-4 flex flex-col gap-3 bg-background">
          <button onClick={handleExplore} className="text-left text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
            <Search className="w-4 h-4" />
            {t("nav.explore")}
          </button>
          <Link to="/publish" onClick={() => setMenuOpen(false)} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
            <Plus className="w-4 h-4" />
            {t("nav.publish")}
          </Link>
          <Link to="/tokens" onClick={() => setMenuOpen(false)} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
            <Coins className="w-4 h-4" />
            {t("nav.tokens")}
          </Link>
          <Link to="/leaderboard" onClick={() => setMenuOpen(false)} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
            <Trophy className="w-4 h-4" />
            {t("nav.leaderboard")}
          </Link>
          {user && (
            <button onClick={handleActivePickups} className="text-left text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
              <Clock className="w-4 h-4" />
              {t("nav.active_pickups")}
            </button>
          )}
          {user && (
            <button onClick={handleMyItems} className="text-left text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
              <Package className="w-4 h-4" />
              {t("nav.my_items")}
            </button>
          )}
          <a href="#faq" onClick={() => setMenuOpen(false)} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
            <HelpCircle className="w-4 h-4" />
            {t("nav.faq")}
          </a>
          {user && (
            <Link to="/profile" onClick={() => setMenuOpen(false)} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
              <UserAvatar
                seed={displayName}
                src={myProfile?.avatar_url}
                className="w-6 h-6 rounded-md"
                alt=""
              />
              <span className="truncate">{displayName || t("nav.profile")}</span>
            </Link>
          )}
          <div className="flex items-center justify-between py-2">
            <LanguageSwitcher />
            <button
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="text-muted-foreground hover:text-foreground flex items-center gap-2 font-medium"
            >
              {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span className="text-sm">{theme === "dark" ? "Light" : "Dark"}</span>
            </button>
          </div>
          {!user && (
            <Button className="rounded-lg w-full" onClick={handleAuth}>
              {t("nav.login")}
            </Button>
          )}
        </div>
      )}
    </header>
  );
};

export default Header;
