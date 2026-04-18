import Header from "@/components/Header";
import { useLeaderboard, useAvailableCities, useAvailableCountries, useMyProfile, type LeaderboardScope } from "@/hooks/useLeaderboard";
import { useI18n } from "@/i18n/I18nContext";
import { useAuth } from "@/contexts/AuthContext";
import { useState } from "react";
import { Trophy, Crown, Medal, Star, MapPin, ChevronDown, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";

const getRankIcon = (index: number) => {
  if (index === 0) return <Crown className="w-6 h-6 text-primary" />;
  if (index === 1) return <Medal className="w-5 h-5 text-muted-foreground" />;
  if (index === 2) return <Medal className="w-5 h-5 text-accent-foreground" />;
  return null;
};

const Leaderboard = () => {
  const { t } = useI18n();
  const { user } = useAuth();
  const [scope, setScope] = useState<LeaderboardScope>("country");
  const [selectedFilter, setSelectedFilter] = useState("all");
  const { data: entries = [], isLoading } = useLeaderboard(scope, selectedFilter);
  const { data: cities = [] } = useAvailableCities();
  const { data: countries = [] } = useAvailableCountries();
  const { data: myProfile } = useMyProfile() as { data: any };
  const queryClient = useQueryClient();

  const [editingCity, setEditingCity] = useState(false);
  const [cityInput, setCityInput] = useState(myProfile?.city || "");
  const [countryInput, setCountryInput] = useState(myProfile?.country || "");
  const [nameInput, setNameInput] = useState(myProfile?.display_name || "");
  const [saving, setSaving] = useState(false);

  const needsSetup = user && (!myProfile?.city || !myProfile?.country);

  const handleSaveProfile = async () => {
    if (!user || !cityInput.trim() || !countryInput.trim()) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("user_profiles")
        .upsert({
          user_id: user.id,
          city: cityInput.trim(),
          country: countryInput.trim(),
          display_name: nameInput.trim() || user.user_metadata?.full_name || "Anonimo",
        }, { onConflict: "user_id" });

      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      queryClient.invalidateQueries({ queryKey: ["leaderboard-cities"] });
      queryClient.invalidateQueries({ queryKey: ["leaderboard-countries"] });
      setEditingCity(false);
      toast({ title: t("leaderboard.profile_saved") });
    } catch {
      toast({ title: t("leaderboard.save_error"), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const myRank = user ? entries.findIndex((e) => e.user_id === user.id) + 1 : 0;
  const filterOptions = scope === "city" ? cities : countries;
  const allLabel = scope === "city" ? t("leaderboard.all_cities") : t("leaderboard.all_countries");

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-6">
        {/* Title */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-1.5 rounded-full text-sm font-semibold mb-3">
            <Trophy className="w-4 h-4" />
            {t("leaderboard.badge")}
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
            {t("leaderboard.title")}
          </h1>
          <p className="text-sm my-[10px]" dangerouslySetInnerHTML={{ __html: t("leaderboard.subtitle") }} />
        </div>

        {/* Points info badge */}
        <div className="rounded-xl border border-border bg-secondary/30 p-3 mb-6 flex items-start gap-2">
          <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <p className="text-xs text-muted-foreground leading-relaxed">
            {t("leaderboard.points_info")}
          </p>
        </div>

        {/* Setup profile / edit city */}
        {user && (needsSetup || editingCity) && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 mb-6 space-y-3">
            <p className="text-sm font-medium text-foreground">
              {needsSetup ? t("leaderboard.setup_prompt") : t("leaderboard.edit_city")}
            </p>
            <Input
              placeholder={t("leaderboard.name_placeholder")}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
            />
            <Input
              placeholder={t("leaderboard.city_placeholder")}
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
            />
            <Input
              placeholder={t("leaderboard.country_placeholder")}
              value={countryInput}
              onChange={(e) => setCountryInput(e.target.value)}
            />
            <div className="flex gap-2">
              <Button size="sm" className="rounded-lg" onClick={handleSaveProfile} disabled={saving || !cityInput.trim() || !countryInput.trim()}>
                {saving ? "..." : t("leaderboard.save")}
              </Button>
              {!needsSetup && (
                <Button size="sm" variant="ghost" className="rounded-lg" onClick={() => setEditingCity(false)}>
                  {t("item.confirm_cancel")}
                </Button>
              )}
            </div>
          </div>
        )}

        {/* My rank card */}
        {user && myProfile?.city && myProfile?.country && !editingCity && (
          <div className="rounded-xl border border-border bg-secondary/50 p-4 mb-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center">
                <Star className="w-5 h-5 text-primary" />
              </div>
              <div>
                <p className="font-semibold text-foreground text-sm">
                  {myProfile.display_name || "—"}
                </p>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {myProfile.city}, {myProfile.country}
                  {myRank > 0 && ` · #${myRank}`}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-foreground">{myProfile.points || 0}</p>
              <p className="text-xs text-muted-foreground">{t("leaderboard.points")}</p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => {
              setEditingCity(true);
              setCityInput(myProfile.city || "");
              setCountryInput(myProfile.country || "");
              setNameInput(myProfile.display_name || "");
            }}>
              <ChevronDown className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* Scope toggle */}
        <div className="flex gap-2 mb-3">
          <Button
            size="sm"
            variant={scope === "country" ? "default" : "outline"}
            className="rounded-full flex-1"
            onClick={() => { setScope("country"); setSelectedFilter("all"); }}
          >
            {t("leaderboard.view_country")}
          </Button>
          <Button
            size="sm"
            variant={scope === "city" ? "default" : "outline"}
            className="rounded-full flex-1"
            onClick={() => { setScope("city"); setSelectedFilter("all"); }}
          >
            {t("leaderboard.view_city")}
          </Button>
        </div>

        {/* Filter chips */}
        <div className="flex gap-2 overflow-x-auto pb-2 mb-4 scrollbar-none">
          <Button
            size="sm"
            variant={selectedFilter === "all" ? "default" : "outline"}
            className="rounded-full shrink-0"
            onClick={() => setSelectedFilter("all")}
          >
            {allLabel}
          </Button>
          {filterOptions.map((opt) => (
            <Button
              key={opt}
              size="sm"
              variant={selectedFilter === opt ? "default" : "outline"}
              className="rounded-full shrink-0"
              onClick={() => setSelectedFilter(opt)}
            >
              {opt}
            </Button>
          ))}
        </div>

        {/* Leaderboard list */}
        {isLoading ? (
          <div className="text-center text-muted-foreground py-12">{t("items.loading")}</div>
        ) : entries.length === 0 ? (
          <div className="text-center py-12">
            <Trophy className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">{t("leaderboard.empty")}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {entries.map((entry, i) => {
              const isMe = user?.id === entry.user_id;
              return (
                <div
                  key={entry.user_id}
                  className={`flex items-center gap-3 rounded-xl border p-3 transition-colors ${
                    isMe ? "border-primary bg-primary/5" : "border-border hover:bg-secondary/50"
                  }`}
                >
                  <div className="w-8 text-center shrink-0">
                    {i < 3 ? getRankIcon(i) : (
                      <span className="text-sm font-bold text-muted-foreground">{i + 1}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground text-sm truncate">
                      {entry.display_name || "Anonimo"}
                      {isMe && <span className="text-primary ml-1">({t("leaderboard.you")})</span>}
                    </p>
                    {(entry.city || entry.country) && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {[entry.city, entry.country].filter(Boolean).join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-foreground">{entry.points}</p>
                    <p className="text-[10px] text-muted-foreground">{t("leaderboard.points")}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default Leaderboard;
