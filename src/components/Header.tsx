import { Button } from "@/components/ui/button";
import { Plus, Search, Menu, X, LogOut, Coins, HelpCircle, UserCircle, Trophy, Clock, Package, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import NotificationBell from "@/components/NotificationBell";
import { useMyProfile } from "@/hooks/useLeaderboard";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { useMyClaims } from "@/hooks/useMyClaims";
import { toast } from "sonner";
import { scrollToSection } from "@/lib/scrollToSection";
import UserAvatar from "@/components/UserAvatar";
import logoImg from "@/assets/logo.svg";
import wordmark from "@/assets/logo-wordmark.svg";

const Header = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useI18n();

  const isActive = (path: string) => location.pathname === path;
  const navLink = (active: boolean) =>
    `font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
      active ? "text-primary" : "text-muted-foreground hover:text-foreground"
    }`;
  const navLinkMobile = (active: boolean) =>
    `font-medium flex items-center gap-2 py-2 transition-colors ${
      active ? "text-primary" : "text-muted-foreground hover:text-foreground"
    }`;
  const { data: myProfile } = useMyProfile() as { data: any };
  const { data: isAdmin } = useIsAdmin();
  const { activeClaims } = useMyClaims();
  const displayName = myProfile?.display_name || user?.email?.split("@")[0] || "";

  const handleExplore = () => {
    setMenuOpen(false);
    if (window.location.pathname !== "/") {
      navigate("/", { state: { scrollToSection: "items" } });
    } else {
      // Defer until the (mobile) menu has collapsed and the layout reflowed,
      // otherwise the open menu's height throws off the scroll target.
      requestAnimationFrame(() => scrollToSection("items", { offset: 20 }));
    }
  };

  const handleFaq = () => {
    setMenuOpen(false);
    if (window.location.pathname !== "/") {
      navigate("/", { state: { scrollToSection: "faq" } });
    } else {
      requestAnimationFrame(() => scrollToSection("faq", { offset: 20, behavior: "auto" }));
    }
  };

  const handleActivePickups = () => {
    setMenuOpen(false);
    if (!activeClaims || activeClaims.length === 0) {
      toast.info("Non hai ritiri in corso al momento.");
      return;
    }
    navigate("/profile", { state: { tab: "pickups" } });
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
    <header className="sticky top-0 z-50 border-b border-border bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/65 shadow-[0_1px_0_0_hsl(var(--border)),0_8px_24px_-16px_rgba(0,0,0,0.25)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-5 flex justify-between items-center">
        <div
          className="group flex items-center gap-2 cursor-pointer"
          onClick={() => navigate("/")}
        >
          <img
            src={logoImg}
            alt="RE-KEY logo"
            width={32}
            height={32}
            className="w-8 h-8 transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-105"
          />
          <h1 className="m-0 leading-none">
            <img
              src={wordmark}
              alt="RE-KEY"
              className="h-5 sm:h-6 w-auto transition-transform duration-300 group-hover:scale-105"
            />
          </h1>
        </div>

        <nav className="hidden md:flex items-center gap-3 lg:gap-4 text-sm lg:text-[15px]">
          <button onClick={handleExplore} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
            <Search className="w-4 h-4" />
            {t("nav.explore")}
          </button>
          <Link to="/publish" className={navLink(isActive("/publish"))}>
            <Plus className="w-4 h-4" />
            {t("nav.publish")}
          </Link>
          <Link to="/keys" className={navLink(isActive("/keys"))}>
            <Coins className="w-4 h-4" />
            {t("nav.tokens")}
          </Link>
          <Link to="/leaderboard" className={navLink(isActive("/leaderboard"))}>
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
          <button onClick={handleFaq} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
            <HelpCircle className="w-4 h-4" />
            {t("nav.faq")}
          </button>
          {isAdmin && (
            <Link to="/admin" className="text-primary hover:opacity-80 font-medium flex items-center gap-1.5 whitespace-nowrap">
              <ShieldCheck className="w-4 h-4" />
              Admin
            </Link>
          )}
          <LanguageSwitcher />
          {user && <NotificationBell />}
          {user ? (
            <Link to="/profile" state={{ tab: "profile" }} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-1.5 whitespace-nowrap">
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
          <Link to="/publish" onClick={() => setMenuOpen(false)} className={navLinkMobile(isActive("/publish"))}>
            <Plus className="w-4 h-4" />
            {t("nav.publish")}
          </Link>
          <Link to="/keys" onClick={() => setMenuOpen(false)} className={navLinkMobile(isActive("/keys"))}>
            <Coins className="w-4 h-4" />
            {t("nav.tokens")}
          </Link>
          <Link to="/leaderboard" onClick={() => setMenuOpen(false)} className={navLinkMobile(isActive("/leaderboard"))}>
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
          <button onClick={handleFaq} className="text-left text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
            <HelpCircle className="w-4 h-4" />
            {t("nav.faq")}
          </button>
          {isAdmin && (
            <Link to="/admin" onClick={() => setMenuOpen(false)} className="text-primary hover:opacity-80 font-medium flex items-center gap-2 py-2">
              <ShieldCheck className="w-4 h-4" />
              Admin
            </Link>
          )}
          {user && (
            <Link to="/profile" state={{ tab: "profile" }} onClick={() => setMenuOpen(false)} className="text-muted-foreground hover:text-foreground font-medium flex items-center gap-2 py-2">
              <UserAvatar
                seed={displayName}
                src={myProfile?.avatar_url}
                className="w-6 h-6 rounded-md"
                alt=""
              />
              <span className="truncate">{displayName || t("nav.profile")}</span>
            </Link>
          )}
          <div className="flex items-center py-2">
            <LanguageSwitcher />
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
