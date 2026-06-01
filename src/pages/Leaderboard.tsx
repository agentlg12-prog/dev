import Header from "@/components/Header";
import {
  useLeaderboard,
  useUrbanAreas,
  useMyProfile,
  useMyLeaderboardRank,
  useMyMonthlyPoints,
} from "@/hooks/useLeaderboard";
import { useI18n } from "@/i18n/I18nContext";
import { useAuth } from "@/contexts/AuthContext";
import { useMemo, useState } from "react";
import { Trophy, Crown, Medal, Star, MapPin, AlertCircle, Search, Globe, Navigation, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { useDefaultUrbanArea } from "@/hooks/useDefaultUrbanArea";
import UrbanAreaSearchDialog from "@/components/UrbanAreaSearchDialog";

const getRankMedal = (index: number) => {
  const base =
    "inline-flex h-7 w-7 items-center justify-center rounded-full ring-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]";
  if (index === 0)
    return (
      <span className={`${base} bg-gradient-to-b from-primary to-amber-600 ring-amber-700/40`}>
        <Crown className="w-4 h-4 text-primary-foreground" />
      </span>
    );
  if (index === 1)
    return (
      <span className={`${base} bg-gradient-to-b from-slate-200 to-slate-400 ring-slate-400/60`}>
        <Medal className="w-4 h-4 text-slate-700" />
      </span>
    );
  if (index === 2)
    return (
      <span className={`${base} bg-gradient-to-b from-amber-500 to-amber-700 ring-amber-800/50`}>
        <Medal className="w-4 h-4 text-white" />
      </span>
    );
  return null;
};

// Per-rank row accent for the top 3 (gold / silver / bronze)
const getRankRowClass = (index: number, isMe: boolean) => {
  if (isMe) return "border-primary bg-primary/5 ui-card";
  if (index === 0)
    return "border-primary/50 bg-gradient-to-r from-primary/10 to-transparent ui-card";
  if (index === 1)
    return "border-slate-300/70 dark:border-slate-500/40 bg-gradient-to-r from-slate-300/25 to-transparent ui-card";
  if (index === 2)
    return "border-amber-700/30 bg-gradient-to-r from-amber-500/10 to-transparent ui-card";
  return "border-border hover:bg-secondary/50 hover:-translate-y-0.5 transition-transform";
};

const Leaderboard = () => {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { urbanAreaId: selectedUrbanArea, setUrbanAreaId, source, resolving, refreshFromGeo } = useDefaultUrbanArea();
  const [searchOpen, setSearchOpen] = useState(false);
  const { data: entries = [], isLoading, isError, refetch, isRefetching } = useLeaderboard(selectedUrbanArea);
  const { data: urbanAreas = [] } = useUrbanAreas();
  const { data: myProfile } = useMyProfile() as { data: any };
  const { data: myGlobalRank } = useMyLeaderboardRank(selectedUrbanArea);
  const { data: myMonthlyPoints = 0 } = useMyMonthlyPoints();

  const currentUrbanAreaName = useMemo(() => {
    if (resolving && selectedUrbanArea === "all") return "Rilevamento posizione…";
    if (selectedUrbanArea === "all") return "Scegli la tua Urban Area";
    return urbanAreas.find((ua) => ua.id === selectedUrbanArea)?.name ?? "Urban Area";
  }, [selectedUrbanArea, urbanAreas, resolving]);

  const myRankInList = user ? entries.findIndex((e) => e.user_id === user.id) + 1 : 0;
  const myRank = myRankInList > 0 ? myRankInList : (myGlobalRank ?? 0);
  const isOutsideTop = !!user && myRankInList === 0 && (myGlobalRank ?? 0) > 0;
  const hasNoMonthlyPoints = !!myProfile && myMonthlyPoints === 0;

  // Distance from podium = points needed to reach 3rd place
  const podiumPoints = entries[2]?.points ?? 0;
  const distanceFromPodium =
    podiumPoints > 0 && myMonthlyPoints < podiumPoints ? podiumPoints - myMonthlyPoints : 0;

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

        {/* How leaderboard works link */}
        <div className="mb-6 flex justify-center">
          <button
            type="button"
            onClick={() =>
              navigate("/", { state: { scrollToSection: "faq", openFaq: "faq-8" } })
            }
            className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {t("leaderboard.how_link")}
          </button>
        </div>

        {/* My rank card */}
        {user && myProfile && (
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
                  {myProfile.country || "—"}
                  {myRank > 0 && ` · #${myRank}`}
                </p>
              </div>
            </div>
            <div className="text-right">
              {hasNoMonthlyPoints ? (
                <p className="text-xs text-muted-foreground max-w-[140px]">
                  Completa il tuo primo scambio per entrare in classifica
                </p>
              ) : (
                <>
                  <p className="text-2xl font-bold text-foreground">{myMonthlyPoints}</p>
                  <p className="text-xs text-muted-foreground">punti / mese</p>
                  {distanceFromPodium > 0 && (
                    <p className="text-[10px] text-primary mt-0.5">−{distanceFromPodium} dal podio</p>
                  )}
                </>
              )}
            </div>
            <Button size="sm" variant="ghost" onClick={() => navigate("/profile")}>
              {t("leaderboard.edit_profile")}
            </Button>
          </div>
        )}

        {/* Urban Area selector — single clickable badge */}
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full inline-flex items-center gap-2 rounded-full bg-primary/10 hover:bg-primary/15 active:bg-primary/20 text-primary px-4 py-2.5 transition-colors"
            aria-label="Cambia Urban Area"
          >
            {selectedUrbanArea === "all" ? (
              <Globe className="w-4 h-4 shrink-0" />
            ) : source === "geo" ? (
              <Navigation className="w-4 h-4 shrink-0" />
            ) : (
              <MapPin className="w-4 h-4 shrink-0" />
            )}
            <span className="text-sm font-semibold truncate flex-1 text-left">{currentUrbanAreaName}</span>
            <span className="text-xs opacity-80 shrink-0 inline-flex items-center gap-1">
              <Search className="w-3.5 h-3.5" />
              Cambia
            </span>
          </button>
        </div>

        <UrbanAreaSearchDialog
          open={searchOpen}
          onOpenChange={setSearchOpen}
          currentId={selectedUrbanArea}
          onSelect={(id) => setUrbanAreaId(id, "manual")}
          onUseLocation={refreshFromGeo}
        />

        {/* Leaderboard list */}
        {isLoading ? (
          <div className="text-center text-muted-foreground py-12">{t("items.loading")}</div>
        ) : isError ? (
          <div className="text-center py-12 rounded-xl border border-border bg-secondary/30">
            <AlertCircle className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground mb-4">Impossibile caricare la classifica.</p>
            <Button size="sm" onClick={() => refetch()} disabled={isRefetching}>
              {isRefetching ? "..." : "Riprova"}
            </Button>
          </div>
        ) : entries.length === 0 ? (
          <div className="text-center py-12">
            <Trophy className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">{t("leaderboard.empty")}</p>
          </div>
        ) : (
          <>
          <div className="space-y-2">
            {entries.map((entry, i) => {
              const isMe = user?.id === entry.user_id;
              return (
                <div
                  key={entry.user_id}
                  className={`flex items-center gap-3 rounded-xl border p-3 ${getRankRowClass(i, isMe)}`}
                >
                  <div className="w-8 flex items-center justify-center shrink-0">
                    {i < 3 ? getRankMedal(i) : (
                      <span className="text-sm font-bold text-muted-foreground">{i + 1}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-foreground text-sm truncate">
                      {entry.display_name || t("leaderboard.anonymous")}
                      {isMe && <span className="text-primary ml-1">({t("leaderboard.you")})</span>}
                    </p>
                    {entry.country && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {entry.country}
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
          {isOutsideTop && (
            <div className="mt-4 rounded-xl border border-dashed border-border p-3 flex items-center justify-between bg-secondary/30">
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-muted-foreground w-8 text-center">#{myGlobalRank}</span>
                <p className="text-sm font-medium text-foreground">
                  {myProfile?.display_name || t("leaderboard.anonymous")}{" "}
                  <span className="text-primary">({t("leaderboard.you")})</span>
                </p>
              </div>
              <p className="font-bold text-foreground">{myProfile?.points ?? 0}</p>
            </div>
          )}
          </>
        )}
      </main>
    </div>
  );
};

export default Leaderboard;
