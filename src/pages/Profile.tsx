import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { useUserKeys } from "@/hooks/useUserKeys";
import { useMyItems } from "@/hooks/useMyItems";
import { useMyFavorites } from "@/hooks/useMyFavorites";
import { useMyClaims } from "@/hooks/useMyClaims";
import { useMyWithdrawnItems } from "@/hooks/useMyWithdrawnItems";
import Header from "@/components/Header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { User, Package, Heart, ArrowRight, Coins, Clock, CheckCircle, XCircle, Trash2, Pencil, RotateCcw, AlertTriangle, LogOut, Trophy, MapPin, Upload, Sparkles, Moon, Sun, Download, Loader2, Flag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import keyIcon from "@/assets/logo.svg";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useMyProfile, useUrbanAreas } from "@/hooks/useLeaderboard";
import { formatUrbanAreaName } from "@/lib/urbanAreaName";
import { useTheme } from "@/contexts/ThemeContext";
import { useSubscription } from "@/hooks/useSubscription";
import { generateFunnyName } from "@/lib/nameGenerator";
import { generatePixelAvatarDataUrl, generateRandomPixelAvatarDataUrl } from "@/lib/pixelAvatar";
import UserAvatar from "@/components/UserAvatar";
import { detectCountry } from "@/lib/geoCountry";
import { useQueryClient } from "@tanstack/react-query";

const Profile = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading, signOut } = useAuth();
  const { t, locale } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const { balance } = useUserKeys();
  const { data: myItems = [] } = useMyItems();
  const { data: favorites = [] } = useMyFavorites();
  const { activeClaims, pastClaims, claimsOnMyItems } = useMyClaims();
  const { data: withdrawnItems = [], refetch: refetchWithdrawn } = useMyWithdrawnItems();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [activeTab, setActiveTab] = useState("profile");
  const [republishing, setRepublishing] = useState<string | null>(null);
  const [itemToDelete, setItemToDelete] = useState<{ id: string; title: string } | null>(null);
  const [deletingItem, setDeletingItem] = useState(false);
  const [republishConfirm, setRepublishConfirm] = useState<{ id: string; title: string } | null>(null);
  const [myReports, setMyReports] = useState<Array<{ id: string; reason_category: string; status: string; created_at: string }>>([]);

  const { data: myProfile, refetch: refetchProfile } = useMyProfile() as { data: any; refetch: () => void };
  const { data: urbanAreas = [] } = useUrbanAreas();
  const myUrbanAreaName = (() => {
    const ua = urbanAreas.find((a) => a.id === myProfile?.urban_area_id);
    return ua ? formatUrbanAreaName(ua.name, locale) : null;
  })();
  const { isPremium, subscription } = useSubscription();
  const queryClient = useQueryClient();
  const [nameInput, setNameInput] = useState("");
  const [countryInput, setCountryInput] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [detectingCountry, setDetectingCountry] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [regeneratingAvatar, setRegeneratingAvatar] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate("/login", { state: { from: location.pathname + location.search, reason: "profile" } });
  }, [loading, user, navigate, location]);

  // Le mie segnalazioni (DSA Notice & Action) — RLS limita alle proprie.
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("content_reports")
        .select("id, reason_category, status, created_at")
        .order("created_at", { ascending: false })
        .limit(50);
      if (data) setMyReports(data);
    })();
  }, [user]);

  // Scroll to a section if requested via navigation state
  useEffect(() => {
    const target = (location.state as any)?.scrollToSection as string | undefined;
    const tab = (location.state as any)?.tab as string | undefined;
    if (tab) setActiveTab(tab);
    if (!target || loading || !user) return;
    const tryScroll = (attempt = 0) => {
      const el = document.getElementById(target);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        window.history.replaceState({}, document.title);
      } else if (attempt < 20) {
        setTimeout(() => tryScroll(attempt + 1), 100);
      }
    };
    tryScroll();
  }, [location.state, loading, user]);

  // Auto-create profile on first login: funny name + geo-detected country
  useEffect(() => {
    if (!user || myProfile === undefined) return;
    if (myProfile && myProfile.display_name && myProfile.country && myProfile.avatar_url) return;

    const init = async () => {
      const display_name = myProfile?.display_name || generateFunnyName();
      let country = myProfile?.country || null;
      if (!country) {
        country = await detectCountry();
      }
      const avatar_url =
        myProfile?.avatar_url || generatePixelAvatarDataUrl(display_name, 128);
      await supabase.from("user_profiles").upsert(
        { user_id: user.id, display_name, country, avatar_url },
        { onConflict: "user_id" }
      );
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["urban-areas"] });
    };
    init();
  }, [user, myProfile, queryClient]);

  // Sync inputs when profile loads
  useEffect(() => {
    if (myProfile) {
      setNameInput(myProfile.display_name || "");
      setCountryInput(myProfile.country || "");
    }
  }, [myProfile]);

  if (loading || !user) return null;

  const meta = user.user_metadata;

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-account");
      if (error) throw error;
      await supabase.auth.signOut();
      navigate("/");
    } catch (err: any) {
      toast({ title: t("profile.delete_error"), variant: "destructive" });
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  // GDPR art. 15 / 20: download all personal data as a JSON file.
  const handleExportData = async () => {
    if (!user) return;
    setExporting(true);
    try {
      const { data, error } = await supabase.functions.invoke("export-user-data");
      if (error || !data) throw error || new Error("no data");
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rekey-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast({ title: t("profile.export_done") });
    } catch {
      toast({ title: t("profile.export_error"), variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  const handleRepublish = async (itemId: string) => {
    setRepublishing(itemId);
    try {
      const { error } = await supabase.rpc("republish_item", { p_item_id: itemId });
      if (error) throw error;
      toast({ title: t("profile.republished") });
      refetchWithdrawn();
      queryClient.invalidateQueries({ queryKey: ["my-items", user?.id] });
    } catch {
      toast({ title: t("profile.republish_error"), variant: "destructive" });
    } finally {
      setRepublishing(null);
      setRepublishConfirm(null);
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    try {
      const trimmedCountry = countryInput.trim() || null;
      // NB: do NOT touch urban_area_id here — it's the user's FIRST registered
      // position (set via geo consent / leaderboard / a published item's address,
      // first-write-wins) and must not be overwritten by editing the country.
      const { error } = await supabase.from("user_profiles").upsert(
        {
          user_id: user.id,
          display_name: nameInput.trim() || generateFunnyName(),
          country: trimmedCountry,
        },
        { onConflict: "user_id" }
      );
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["urban-areas"] });
      toast({ title: t("profile.profile_saved") });
    } catch {
      toast({ title: t("profile.save_error"), variant: "destructive" });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDetectCountry = async () => {
    setDetectingCountry(true);
    try {
      const c = await detectCountry();
      if (c) {
        setCountryInput(c);
      } else {
        toast({ title: t("profile.country_not_found"), variant: "destructive" });
      }
    } finally {
      setDetectingCountry(false);
    }
  };

  const handleRegenerateAvatar = async () => {
    if (!user) return;
    setRegeneratingAvatar(true);
    try {
      const seed = nameInput.trim() || myProfile?.display_name || "anon";
      const avatar_url = generateRandomPixelAvatarDataUrl(seed, 128);
      const { error } = await supabase
        .from("user_profiles")
        .upsert({ user_id: user.id, avatar_url }, { onConflict: "user_id" });
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      toast({ title: t("profile.avatar_regenerated") });
    } catch {
      toast({ title: t("profile.avatar_error"), variant: "destructive" });
    } finally {
      setRegeneratingAvatar(false);
    }
  };

  const handleUploadAvatar = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith("image/")) {
      toast({ title: t("profile.avatar_invalid"), variant: "destructive" });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: t("profile.avatar_too_large"), variant: "destructive" });
      return;
    }
    setUploadingAvatar(true);
    try {
      const ext = (file.name.split(".").pop() || "png").toLowerCase();
      const path = `${user.id}/avatar-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("avatars").getPublicUrl(path);
      const avatar_url = pub.publicUrl;
      const { error } = await supabase
        .from("user_profiles")
        .upsert({ user_id: user.id, avatar_url }, { onConflict: "user_id" });
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      toast({ title: t("profile.avatar_updated") });
    } catch {
      toast({ title: t("profile.avatar_error"), variant: "destructive" });
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="w-full grid grid-cols-4 mb-6">
            <TabsTrigger value="profile" className="gap-1.5 text-xs sm:text-sm px-1 sm:px-3">
              <User className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline truncate">{t("profile.tab_profile")}</span>
            </TabsTrigger>
            <TabsTrigger value="items" className="gap-1.5 text-xs sm:text-sm px-1 sm:px-3">
              <Package className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline truncate">{t("profile.tab_items")}</span>
            </TabsTrigger>
            <TabsTrigger value="pickups" className="gap-1.5 text-xs sm:text-sm px-1 sm:px-3">
              <Clock className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline truncate">{t("profile.active_pickups_title")}</span>
            </TabsTrigger>
            <TabsTrigger value="favorites" className="gap-1.5 text-xs sm:text-sm px-1 sm:px-3">
              <Heart className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline truncate">{t("profile.tab_favorites")}</span>
            </TabsTrigger>
          </TabsList>

          {/* PROFILE TAB */}
          <TabsContent value="profile" className="space-y-6">
            <h1 className="sm:hidden text-xl font-bold text-foreground">{t("profile.tab_profile")}</h1>
            {/* Account info */}
            <div className="panel-bump p-4">
              <h2 className="font-semibold text-foreground mb-3">{t("profile.account")}</h2>
              <div className="flex items-center gap-3 mb-3">
                <UserAvatar
                  seed={myProfile?.display_name || meta?.full_name || meta?.name}
                  src={myProfile?.avatar_url}
                  className="w-16 h-16 rounded-lg"
                  alt=""
                />
                <div className="min-w-0">
                  <p className="font-medium text-foreground truncate">
                    {myProfile?.display_name || meta?.full_name || meta?.name || "—"}
                  </p>
                  <p className="text-sm text-muted-foreground truncate">{user.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 mb-3">
                <label className="inline-flex">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadAvatar(f);
                      e.target.value = "";
                    }}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-lg gap-1.5 cursor-pointer"
                    asChild
                    disabled={uploadingAvatar}
                  >
                    <span>
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingAvatar ? "..." : t("profile.avatar_upload")}
                    </span>
                  </Button>
                </label>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-lg gap-1.5"
                  onClick={handleRegenerateAvatar}
                  disabled={regeneratingAvatar}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {regeneratingAvatar ? "..." : t("profile.avatar_regenerate")}
                </Button>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="rounded-lg gap-1.5 w-full sm:w-auto"
                onClick={async () => {
                  await signOut();
                  navigate("/");
                }}
              >
                <LogOut className="w-4 h-4" />
                {t("nav.logout")}
              </Button>
            </div>

            {/* Theme toggle */}
            <div className="panel-bump p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {theme === "dark" ? <Moon className="w-5 h-5 text-muted-foreground" /> : <Sun className="w-5 h-5 text-muted-foreground" />}
                <p className="font-medium text-foreground">{theme === "dark" ? t("profile.dark_mode") : t("profile.light_mode")}</p>
              </div>
              <Button variant="outline" size="sm" className="rounded-lg gap-1.5" onClick={toggleTheme}>
                {theme === "dark" ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {theme === "dark" ? "Light" : "Dark"}
              </Button>
            </div>

            {/* Token balance */}
            <div className="panel-bump p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img src={keyIcon} alt="" className="w-8 h-8" />
                <div>
                  <p className="text-sm text-muted-foreground">{t("profile.balance")}</p>
                  <p className="text-2xl font-bold text-foreground">{balance}</p>
                </div>
              </div>
              <Button variant="outline" size="sm" className="rounded-lg" onClick={() => navigate("/keys")}>
                {t("profile.buy_tokens")}
              </Button>
            </div>

            {/* Premium badge / CTA */}
            {isPremium ? (
              <div className="ui-card rounded-xl border border-primary/40 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <span className="text-primary text-lg">👑</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground flex items-center gap-2 flex-wrap">
                      Premium attivo
                      <span className="px-2 py-0.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-wide">Premium</span>
                    </p>
                    {subscription?.current_period_end && (
                      <p className="text-xs text-muted-foreground truncate">
                        {subscription.cancel_at_period_end ? "termina" : "rinnovo"} il {new Date(subscription.current_period_end).toLocaleDateString("it-IT")}
                      </p>
                    )}
                  </div>
                </div>
                <Button variant="outline" size="sm" className="rounded-lg shrink-0 self-start sm:self-auto" onClick={() => navigate("/premium")}>
                  Gestisci
                </Button>
              </div>
            ) : (
              <div className="panel-bump p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                    <span className="text-primary text-lg">✨</span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">Passa a Premium</p>
                    <p className="text-xs text-muted-foreground truncate">Sblocchi illimitati a €4,99/mese</p>
                  </div>
                </div>
                <Button size="sm" className="rounded-lg shrink-0" onClick={() => navigate("/premium")}>
                  Scopri
                </Button>
              </div>
            )}

            {/* Appeals shortcut */}
            <button
              onClick={() => navigate("/appeals")}
              className="w-full panel-bump p-4 flex items-center justify-between gap-3 text-left hover:bg-accent/40 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                  <span className="text-primary text-lg">🛡️</span>
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">Appelli moderazione</p>
                  <p className="text-xs text-muted-foreground truncate">Richiedi un riesame di pubblicazioni o messaggi bloccati</p>
                </div>
              </div>
              <span className="text-muted-foreground text-sm shrink-0">›</span>
            </button>

            {/* Leaderboard profile */}
            <div className="panel-bump p-4 space-y-3">
              <h2 className="font-semibold text-foreground flex items-center gap-2">
                <Trophy className="w-4 h-4 text-primary" />
                {t("profile.leaderboard_section")}
              </h2>
              <div className="flex items-center justify-between bg-secondary/50 rounded-lg px-3 py-2">
                <span className="text-sm text-muted-foreground">{t("profile.points")}</span>
                <span className="text-2xl font-bold text-foreground">{myProfile?.points ?? 0}</span>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="display_name" className="text-xs">{t("profile.display_name")}</Label>
                <Input
                  id="display_name"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="country" className="text-xs">{t("profile.country")}</Label>
                <div className="flex gap-2">
                  <Input
                    id="country"
                    value={countryInput}
                    onChange={(e) => setCountryInput(e.target.value)}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-lg gap-1.5 shrink-0"
                    onClick={handleDetectCountry}
                    disabled={detectingCountry}
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    {detectingCountry ? t("profile.detecting") : t("profile.detect_country")}
                  </Button>
                </div>
              </div>
              {/* Urban area: the first registered position (read-only). */}
              <div className="space-y-1.5">
                <Label className="text-xs">{t("profile.urban_area")}</Label>
                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm text-foreground">
                  <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="truncate">{myUrbanAreaName || t("profile.urban_area_none")}</span>
                </div>
              </div>
              <Button
                size="sm"
                className="rounded-lg w-full sm:w-auto"
                onClick={handleSaveProfile}
                disabled={
                  savingProfile ||
                  (nameInput === (myProfile?.display_name || "") &&
                    countryInput === (myProfile?.country || ""))
                }
              >
                {savingProfile ? "..." : t("profile.save")}
              </Button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3">
              <div
                className="panel-bump p-3 text-center cursor-pointer"
                onClick={() => setActiveTab("items")}
              >
                <p className="text-2xl font-bold text-foreground">{myItems.length}</p>
                <p className="text-xs text-muted-foreground">{t("profile.published")}</p>
              </div>
              <div
                className="panel-bump p-3 text-center cursor-pointer"
                onClick={() => setActiveTab("pickups")}
              >
                <p className="text-2xl font-bold text-foreground">{activeClaims.length}</p>
                <p className="text-xs text-muted-foreground">{t("profile.active_pickups")}</p>
              </div>
              <div
                className="panel-bump p-3 text-center cursor-pointer"
                onClick={() => {
                  setActiveTab("pickups");
                  const el = document.getElementById("past-pickups-section");
                  if (el) el.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <p className="text-2xl font-bold text-foreground">{pastClaims.length}</p>
                <p className="text-xs text-muted-foreground">{t("profile.past_pickups")}</p>
              </div>
            </div>

            {/* Withdrawn / failed items */}
            <div className="panel-bump p-4">
              <h2 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                {t("profile.withdrawn_title")}
              </h2>
              {withdrawnItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("profile.withdrawn_empty")}</p>
              ) : (
                <div className="space-y-2">
                  {withdrawnItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex gap-3 items-center bg-secondary rounded-lg px-3 py-2"
                    >
                      <img
                        src={item.image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=100&h=100&fit=crop"}
                        alt={item.title}
                        className="w-12 h-12 rounded-lg object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                        {item.address && <p className="text-xs text-muted-foreground">{item.address}</p>}
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        className="shrink-0 gap-1.5 rounded-lg"
                        disabled={republishing === item.id}
                        onClick={() => handleRepublish(item.id)}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {t("profile.republish")}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Export personal data (GDPR art. 15 / 20) */}
            <div className="rounded-xl border border-border p-4">
              <h2 className="font-semibold text-foreground mb-2 flex items-center gap-2">
                <Download className="w-4 h-4" />
                {t("profile.export_title")}
              </h2>
              <p className="text-sm text-muted-foreground mb-3">{t("profile.export_desc")}</p>
              <Button
                variant="outline"
                size="sm"
                className="rounded-lg gap-1.5"
                onClick={handleExportData}
                disabled={exporting}
              >
                {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                {exporting ? t("profile.exporting") : t("profile.export_button")}
              </Button>
            </div>

            {/* My reports (DSA Notice & Action) */}
            <div className="rounded-xl border border-border p-4">
              <h2 className="font-semibold text-foreground mb-2 flex items-center gap-2">
                <Flag className="w-4 h-4" />
                {t("profile.my_reports_title")}
              </h2>
              <p className="text-sm text-muted-foreground mb-3">{t("profile.my_reports_desc")}</p>
              {myReports.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("profile.my_reports_empty")}</p>
              ) : (
                <ul className="space-y-2">
                  {myReports.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2 text-sm rounded-lg bg-muted/50 px-3 py-2">
                      <span className="truncate">{t(`report.cat_${r.reason_category}`)}</span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          r.status === "actioned" ? "bg-primary/10 text-primary"
                          : r.status === "dismissed" ? "bg-muted text-muted-foreground"
                          : "bg-amber-500/10 text-amber-600"
                        }`}>
                          {t(`report.status_${r.status}`)}
                        </span>
                        <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString(locale)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Delete account */}
            <div className="rounded-xl border border-destructive/30 p-4">
              <h2 className="font-semibold text-destructive mb-2 flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                {t("profile.delete_account")}
              </h2>
              <p className="text-sm text-muted-foreground mb-3">{t("profile.delete_account_desc")}</p>
              <Button
                variant="destructive"
                size="sm"
                className="rounded-lg"
                onClick={() => setDeleteOpen(true)}
              >
                {t("profile.delete_account")}
              </Button>
            </div>
          </TabsContent>

          {/* PICKUPS TAB */}
          <TabsContent value="pickups" className="space-y-6">
            <h1 className="sm:hidden text-xl font-bold text-foreground">{t("profile.active_pickups_title")}</h1>
            {activeClaims.length === 0 && pastClaims.length === 0 && (
              <div className="text-center py-12">
                <Clock className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground">{t("profile.active_pickups_title")}</p>
              </div>
            )}

            {activeClaims.length > 0 && (
              <div className="space-y-3">
                <h2 className="font-semibold text-foreground flex items-center gap-2">
                  <Clock className="w-4 h-4 text-primary" />
                  {t("profile.active_pickups_title")}
                </h2>
                <div className="space-y-3">
                  {activeClaims.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap gap-3 items-center panel-bump p-3 cursor-pointer hover:bg-secondary/50"
                      onClick={() => navigate(`/item/${c.item_id}`)}
                    >
                      <img
                        src={c.item_image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=100&h=100&fit=crop"}
                        alt={c.item_title || ""}
                        className="w-16 h-16 rounded-lg object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground truncate">{c.item_title || c.item_id}</p>
                        {c.item_address && <p className="text-xs text-muted-foreground truncate">{c.item_address}</p>}
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                          {t("item.status.in_negotiation")}
                        </span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 hidden sm:block" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {claimsOnMyItems.length > 0 && (
              <div className="space-y-3">
                <h2 className="font-semibold text-foreground flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary" />
                  {t("profile.claims_on_my_items") || "Richieste sui miei oggetti"}
                </h2>
                <div className="space-y-3">
                  {claimsOnMyItems.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap gap-3 items-center rounded-xl border border-primary/30 p-3 cursor-pointer hover:bg-secondary/50"
                      onClick={() => navigate(`/item/${c.item_id}`)}
                    >
                      <img
                        src={c.item_image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=100&h=100&fit=crop"}
                        alt={c.item_title || ""}
                        className="w-16 h-16 rounded-lg object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground truncate">{c.item_title || c.item_id}</p>
                        {c.item_address && <p className="text-xs text-muted-foreground truncate">{c.item_address}</p>}
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-primary/10 text-primary">
                          {t("profile.someone_claimed") || "Qualcuno ha sbloccato"}
                        </span>
                      </div>
                      <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 hidden sm:block" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {pastClaims.length > 0 && (
              <div id="past-pickups-section" className="space-y-3">
                <h2 className="font-semibold text-foreground flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-muted-foreground" />
                  {t("profile.past_pickups_title")}
                </h2>
                <div className="space-y-3">
                  {pastClaims.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap gap-3 items-center panel-bump p-3"
                    >
                      <img
                        src={c.item_image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=100&h=100&fit=crop"}
                        alt={c.item_title || ""}
                        className="w-16 h-16 rounded-lg object-cover shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-foreground truncate">{c.item_title || c.item_id}</p>
                        {c.item_address && <p className="text-xs text-muted-foreground truncate">{c.item_address}</p>}
                      </div>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {c.status === "completed" ? "✓" : "✗"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>

          {/* MY ITEMS TAB */}
          <TabsContent value="items" className="space-y-4">
            <h1 className="sm:hidden text-xl font-bold text-foreground">{t("profile.tab_items")}</h1>
            {myItems.length === 0 && (
              <div className="text-center py-12">
                <Package className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground mb-4">{t("profile.no_items")}</p>
                <Button className="rounded-lg" onClick={() => navigate("/publish")}>
                  {t("nav.publish")}
                </Button>
              </div>
            )}
            {myItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap gap-3 items-center panel-bump p-3 cursor-pointer hover:bg-secondary/50"
                onClick={() => {
                  navigate(`/item/${item.id}`);
                }}
              >
                <img
                  src={item.image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=100&h=100&fit=crop"}
                  alt={item.title}
                  className="w-16 h-16 rounded-lg object-cover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground truncate">{item.title}</p>
                  {item.address && <p className="text-xs text-muted-foreground">{item.address}</p>}
                  {(() => {
                    const styles: Record<string, string> = {
                      available: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
                      in_negotiation: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
                      reserved: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
                      claimed: "bg-muted text-muted-foreground",
                      withdrawn: "bg-muted text-muted-foreground",
                      pickup_failed: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
                    };
                    const cls = styles[item.status] || "bg-muted text-muted-foreground";
                    const label = t(`item.status.${item.status}` as any) || item.status;
                    return (
                      <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-medium ${cls}`}>
                        {label}
                      </span>
                    );
                  })()}
                </div>
                {item.status !== "in_negotiation" && item.status !== "reserved" && (
                  <div className="flex items-center gap-2 ml-auto basis-full sm:basis-auto justify-end">
                    {item.status === "pickup_failed" && (
                      <Button
                        variant="default"
                        size="sm"
                        className="shrink-0 rounded-lg"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRepublishConfirm({ id: item.id, title: item.title });
                        }}
                      >
                        {t("profile.republish")}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 h-9 w-9"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/publish?edit=${item.id}`);
                      }}
                    >
                      <Pencil className="w-4 h-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 h-9 w-9 text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={(e) => {
                        e.stopPropagation();
                        setItemToDelete({ id: item.id, title: item.title });
                      }}
                      aria-label={t("profile.delete_item")}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                )}
                <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0 hidden sm:block" />
              </div>
            ))}
          </TabsContent>

          {/* FAVORITES TAB */}
          <TabsContent value="favorites" className="space-y-4">
            <h1 className="sm:hidden text-xl font-bold text-foreground">{t("profile.tab_favorites")}</h1>
            {favorites.length === 0 && (
              <div className="text-center py-12">
                <Heart className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <p className="text-muted-foreground mb-4">{t("profile.no_favorites")}</p>
                <Button className="rounded-lg" onClick={() => navigate("/")}>
                  {t("nav.explore")}
                </Button>
              </div>
            )}
            {favorites.map((item) => (
              <div
                key={item.id}
                className="flex gap-3 items-center panel-bump p-3 cursor-pointer hover:bg-secondary/50"
                onClick={() => navigate(`/item/${item.id}`)}
              >
                <img
                  src={item.image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=100&h=100&fit=crop"}
                  alt={item.title}
                  className="w-16 h-16 rounded-lg object-cover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground truncate">{item.title}</p>
                  {item.address && <p className="text-xs text-muted-foreground">{item.address}</p>}
                </div>
                <Heart className="w-4 h-4 text-destructive fill-destructive shrink-0" />
              </div>
            ))}
          </TabsContent>
        </Tabs>
      </main>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("profile.delete_confirm_title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("profile.delete_confirm_desc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("item.confirm_cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteAccount}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "..." : t("profile.delete_account")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!itemToDelete} onOpenChange={(o) => !o && setItemToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("profile.delete_item_confirm_title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("profile.delete_item_confirm_desc").replace("{title}", itemToDelete?.title || "")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("item.confirm_cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!itemToDelete) return;
                setDeletingItem(true);
                const { error } = await supabase.from("items").delete().eq("id", itemToDelete.id);
                setDeletingItem(false);
                if (error) {
                  toast({ title: t("profile.delete_item_error"), variant: "destructive" });
                } else {
                  toast({ title: t("profile.delete_item_success") });
                  queryClient.invalidateQueries({ queryKey: ["my-items"] });
                }
                setItemToDelete(null);
              }}
              disabled={deletingItem}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingItem ? "..." : t("profile.delete_item")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!republishConfirm} onOpenChange={(o) => !o && setRepublishConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="text-left">{t("profile.republish_confirm_title")}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
                <li className="text-left">{t("profile.republish_confirm_body_1")}</li>
                <li className="text-destructive text-left">{t("profile.republish_confirm_body_2")}</li>
              </ul>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("item.confirm_cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => republishConfirm && handleRepublish(republishConfirm.id)}
              disabled={!!republishing}
            >
              {republishing ? "..." : t("profile.republish_confirm_action")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Profile;
